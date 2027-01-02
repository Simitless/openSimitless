import { controlSchema, dataSchema, entryDataSchema, idSchema } from "@simitless/core";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireAppAccess } from "../auth/appAccess";
import { roleAtLeast } from "../auth/roles";
import {
  currentRole,
  currentUserId,
  requireCapability,
  requireUser,
  requireWorkspaceMember,
} from "../auth/session";
import { env } from "../config";
import { controlDb } from "../db/control";
import { dataDbForWorkspace } from "../db/routing";
import { appLockGuard } from "../modules/appLock";
import { type AppMail, asAppSmtp, sendViaAppSmtp } from "../modules/appSmtp";
import { logAction, recordEntryHistory } from "../modules/audit";
import { sendMail } from "../modules/email";
import {
  clearPresence,
  markPresent,
  placeOf,
  presentIn,
  presentInWorkspace,
} from "../modules/presence";
import {
  canReadField,
  lockedFieldErrors,
  ownRowsOnly,
  readOnlyFieldErrors,
  typeAccessDenied,
} from "../modules/entries/acl";
import { removeChildrenRefusal, writeRulesOf } from "../modules/entries/constraints";
import { aggregateRuleErrors, deleteAggregateErrors } from "../modules/entries/childAggregates";
import { periodDeleteRefusal, periodLockErrors } from "../modules/entries/periodLock";
import { composeRecordMails, repeats } from "../modules/entries/recordMail";
import { recordEntryEmails, type SentAboutEntries } from "../modules/entryEmails";
import { readMailFiles } from "../modules/mailAttachments";
import { entryTableFor } from "../modules/entries/entryTable";
import { issuedTouchRefusal } from "../modules/entries/issued";
import { selectionAccess } from "../modules/entries/read";
import {
  acquireFieldLock,
  fieldLocksForEntry,
  fieldLocksInWorkspace,
  forceReleaseFieldLock,
  releaseFieldLock,
} from "../modules/entries/fieldLocks";
import { acquireLock, lockHolder, releaseLock } from "../modules/entries/locks";
import { prepareEntryData } from "../modules/entries/prepare";
import { fromStorage, storageKeyOf, toStorage } from "../modules/entries/storageEncoding";
import {
  atVersion,
  CHANGED_MEANWHILE,
  redoWhileChanged,
  rowVersion,
} from "../modules/entries/versionedWrite";
import { enforceUniqueInTx } from "../modules/entries/unique";
import { type FieldRow, validateEntryData } from "../modules/entries/validate";
import { forgetComments } from "../modules/comments";
import { forgetEntryLinks, indexLinks, referencesInData } from "../modules/entryLinks";
import { markOrphans } from "../modules/orphanObjects";
import { movedTally, voterKey } from "../modules/votes";
import { fileUrlsIn } from "../modules/storageKeys";
import { type RecomputeEvent, scheduleRecompute } from "../modules/entries/recompute";
import { registry } from "../plugins";
import { bus } from "../realtime";
import { resolveScopeZone } from "../modules/requestZone";

const { applications, entryVotes, types } = dataSchema;

const VOTE_KINDS = new Set(["voting", "cumulvote"]);
const MAX_BULK = 500;

/**
 * Every bulk operation names the table it acts on.
 *
 * A bulk action is always launched from one table's view, so the client has
 * the type in hand; with a table per type the server cannot find the rows
 * without it, and binding the ids to a table also stops a caller from sweeping
 * ids it happened to guess from elsewhere.
 */
const bulkUpdateSchema = z.object({
  typeId: idSchema("type"),
  ids: z.array(idSchema("entry")).min(1).max(MAX_BULK),
  data: entryDataSchema,
});
const bulkDeleteSchema = z.object({
  typeId: idSchema("type"),
  ids: z.array(idSchema("entry")).min(1).max(MAX_BULK),
});
const voteSchema = z.object({ value: z.number().int().min(-1).max(1) });
const emailSchema = z.object({
  typeId: idSchema("type"),
  ids: z.array(idSchema("entry")).min(1).max(100),
  emailFieldId: idSchema("type"),
  subject: z.string().min(1).max(500),
  body: z.string().min(1).max(50_000),
  /** Treat the body as rich HTML (sanitized; plain-text fallback derived). */
  html: z.boolean().default(false),
  /** B166: one email per address, covering all of its records. */
  grouped: z.boolean().default(false),
  /** B166: uploaded files every email carries. */
  files: z
    .array(
      z.object({
        url: z.string().max(1200),
        name: z.string().min(1).max(400),
        mime: z.string().max(200).optional(),
      }),
    )
    .max(10)
    .default([]),
  /** B166: file fields whose files go with their own record's email. */
  fileFieldIds: z.array(idSchema("type")).max(10).default([]),
});

/**
 * The record's table, for the routes whose path carries only an entry id.
 * DESIGN-STORAGE.md §10 Q3 — the type is required rather than looked up.
 */
function requiredTypeId(request: { query: unknown }): string | null {
  const { typeId } = (request.query ?? {}) as { typeId?: string };
  return typeof typeId === "string" && typeId !== "" ? typeId : null;
}

/**
 * Whether an entry actually lives in this workspace + app. Edit locks are keyed
 * globally by bare entryId, so without this a member could lock/enumerate locks
 * on another workspace's entry by passing its id — blocking its editors and
 * leaking holder ids. Every lock route binds entryId to the access-checked URL.
 */
async function entryInApp(
  workspaceId: string,
  appId: string,
  typeId: string,
  entryId: string,
): Promise<boolean> {
  const { db } = await dataDbForWorkspace(workspaceId);
  const table = entryTableFor(typeId);
  const [row] = await db
    .select({ id: table.id })
    .from(table)
    .where(and(eq(table.workspaceId, workspaceId), eq(table.appId, appId), eq(table.id, entryId)))
    .limit(1);
  return Boolean(row);
}

export default async function collabRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);
  app.addHook("preHandler", requireAppAccess);
  app.addHook("preHandler", appLockGuard("data-delete", { only: ["/bulk-delete"] }));

  /** Online members (connected sockets). */
  app.get("/workspaces/:workspaceId/presence", async (request) => {
    const { workspaceId } = request.params as { workspaceId: string };
    return { online: bus.onlineUserIds(workspaceId) };
  });

  // ---- #12 P2: who is on this screen --------------------------------------
  /**
   * Presence for one place — a table, or one record of it. Unlike the locks
   * above it grants and refuses nothing; it exists so a maker can see they
   * are not alone before they start typing. The place is derived from
   * access-checked ids, never taken as an opaque string from the client, so
   * presence cannot be used to probe another workspace's rows.
   */
  async function placeFor(
    request: unknown,
    workspaceId: string,
    appId: string,
  ): Promise<string | null> {
    const query = (request as { query?: Record<string, unknown> }).query ?? {};
    const typeId = typeof query.typeId === "string" ? query.typeId : "";
    const entryId = typeof query.entryId === "string" && query.entryId ? query.entryId : null;
    if (!typeId) return null;
    const { db } = await dataDbForWorkspace(workspaceId);
    const [type] = await db
      .select({ id: dataSchema.types.id })
      .from(dataSchema.types)
      .where(
        and(
          eq(dataSchema.types.workspaceId, workspaceId),
          eq(dataSchema.types.appId, appId),
          eq(dataSchema.types.id, typeId),
        ),
      )
      .limit(1);
    if (!type) return null;
    if (entryId && !(await entryInApp(workspaceId, appId, typeId, entryId))) return null;
    return placeOf(workspaceId, typeId, entryId);
  }

  const presenceBase = "/workspaces/:workspaceId/applications/:appId/presence";

  app.get(presenceBase, async (request, reply) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const place = await placeFor(request, workspaceId, appId);
    if (!place) return reply.code(404).send({ error: "place not found" });
    return { viewers: await presentIn(place) };
  });

  app.post(presenceBase, async (request, reply) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const place = await placeFor(request, workspaceId, appId);
    if (!place) return reply.code(404).send({ error: "place not found" });
    const userId = currentUserId(request);
    const before = await presentIn(place);
    await markPresent(place, userId);
    // Announce only an actual arrival: a heartbeat every 20s from every open
    // screen would otherwise broadcast a workspace-wide invalidation storm.
    if (!before.includes(userId))
      bus.publish({ scope: "presence", action: "updated", workspaceId, appId });
    return { viewers: await presentIn(place) };
  });

  app.delete(presenceBase, async (request, reply) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const place = await placeFor(request, workspaceId, appId);
    if (!place) return reply.code(404).send({ error: "place not found" });
    await clearPresence(place, currentUserId(request));
    bus.publish({ scope: "presence", action: "updated", workspaceId, appId });
    return reply.code(204).send();
  });

  // ---- soft edit locks -----------------------------------------------------
  app.post(
    "/workspaces/:workspaceId/applications/:appId/entries/:entryId/lock",
    async (request, reply) => {
      const { workspaceId, appId, entryId } = request.params as {
        workspaceId: string;
        appId: string;
        entryId: string;
      };
      const typeId = requiredTypeId(request);
      if (!typeId) return reply.code(400).send({ error: "typeId query param is required" });
      if (!(await entryInApp(workspaceId, appId, typeId, entryId)))
        return reply.code(404).send({ error: "entry not found" });
      return acquireLock(entryId, currentUserId(request));
    },
  );
  app.delete(
    "/workspaces/:workspaceId/applications/:appId/entries/:entryId/lock",
    async (request, reply) => {
      const { workspaceId, appId, entryId } = request.params as {
        workspaceId: string;
        appId: string;
        entryId: string;
      };
      const typeId = requiredTypeId(request);
      if (!typeId) return reply.code(400).send({ error: "typeId query param is required" });
      if (!(await entryInApp(workspaceId, appId, typeId, entryId)))
        return reply.code(404).send({ error: "entry not found" });
      await releaseLock(entryId, currentUserId(request));
      return reply.code(204).send();
    },
  );
  app.get(
    "/workspaces/:workspaceId/applications/:appId/entries/:entryId/lock",
    async (request, reply) => {
      const { workspaceId, appId, entryId } = request.params as {
        workspaceId: string;
        appId: string;
        entryId: string;
      };
      const typeId = requiredTypeId(request);
      if (!typeId) return reply.code(400).send({ error: "typeId query param is required" });
      if (!(await entryInApp(workspaceId, appId, typeId, entryId)))
        return reply.code(404).send({ error: "entry not found" });
      return { holderId: await lockHolder(entryId) };
    },
  );

  // ---- field-level edit locks (legacy fieldLocker) -------------------------
  // Ephemeral per (entry × field) presence. Broadcast over the realtime bus so
  // peers see holders live; the actual write stays ACL/validation-enforced.
  app.get(
    "/workspaces/:workspaceId/applications/:appId/entries/:entryId/field-locks",
    async (request, reply) => {
      const { workspaceId, appId, entryId } = request.params as {
        workspaceId: string;
        appId: string;
        entryId: string;
      };
      const typeId = requiredTypeId(request);
      if (!typeId) return reply.code(400).send({ error: "typeId query param is required" });
      if (!(await entryInApp(workspaceId, appId, typeId, entryId)))
        return reply.code(404).send({ error: "entry not found" });
      return { locks: await fieldLocksForEntry({ workspaceId, typeId, entryId }) };
    },
  );
  app.post(
    "/workspaces/:workspaceId/applications/:appId/entries/:entryId/fields/:fieldId/lock",
    { schema: { zodBody: voteSchema } },
    async (request, reply) => {
      const { workspaceId, appId, entryId, fieldId } = request.params as {
        workspaceId: string;
        appId: string;
        entryId: string;
        fieldId: string;
      };
      // Viewers never hold edit locks (they can't write anyway); this also stops
      // a read-only visitor from blocking editors.
      if (!roleAtLeast(currentRole(request), "member"))
        return reply.code(403).send({ error: "viewers cannot lock fields" });
      const typeId = requiredTypeId(request);
      if (!typeId) return reply.code(400).send({ error: "typeId query param is required" });
      if (!(await entryInApp(workspaceId, appId, typeId, entryId)))
        return reply.code(404).send({ error: "entry not found" });
      const result = await acquireFieldLock(
        { workspaceId, typeId, entryId, fieldId },
        currentUserId(request),
      );
      if (result.acquired) {
        bus.publish({
          scope: "locks",
          action: "updated",
          workspaceId,
          appId,
          entryId,
          fieldId,
          holderId: result.holderId,
        });
      }
      return result;
    },
  );
  app.delete(
    "/workspaces/:workspaceId/applications/:appId/entries/:entryId/fields/:fieldId/lock",
    async (request, reply) => {
      const { workspaceId, appId, entryId, fieldId } = request.params as {
        workspaceId: string;
        appId: string;
        entryId: string;
        fieldId: string;
      };
      const typeId = requiredTypeId(request);
      if (!typeId) return reply.code(400).send({ error: "typeId query param is required" });
      if (!(await entryInApp(workspaceId, appId, typeId, entryId)))
        return reply.code(404).send({ error: "entry not found" });
      await releaseFieldLock({ workspaceId, typeId, entryId, fieldId }, currentUserId(request));
      bus.publish({ scope: "locks", action: "deleted", workspaceId, appId, entryId, fieldId });
      return reply.code(204).send();
    },
  );

  // ---- B47: who is working, and unsticking a claim -------------------------
  /**
   * Who is in this app right now: every screen somebody has open, and every
   * field claim they hold, with the ids to link to the record and the time
   * left on each claim.
   *
   * `app.edit`, not membership: the list names who is editing what, which is
   * a supervision view rather than a collaboration one — the avatar stack
   * (B46) is the part everybody gets, and it only ever shows the screen you
   * are already on.
   *
   * One endpoint rather than two because the screen is one table: a viewer
   * with no claim and a claim whose holder has since closed the tab are both
   * rows on it, and fetching them separately would let them disagree.
   */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/activity",
    { preHandler: requireCapability("app.edit") },
    async (request) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const { db } = await dataDbForWorkspace(workspaceId);
      const appTypes = await db
        .select({ id: types.id, name: types.name })
        .from(types)
        .where(and(eq(types.workspaceId, workspaceId), eq(types.appId, appId)));
      // Both stores are keyed by workspace, so an app's list is the
      // workspace's filtered by its own tables — never the other way round,
      // or one app's admin would see another app's editors.
      const names = new Map(appTypes.map((type) => [type.id, type.name]));
      const [held, viewers] = await Promise.all([
        fieldLocksInWorkspace(workspaceId),
        presentInWorkspace(workspaceId),
      ]);
      const named = <T extends { typeId: string }>(row: T) => ({
        ...row,
        typeName: names.get(row.typeId) ?? "",
      });
      return {
        locks: held.filter((lock) => names.has(lock.typeId)).map(named),
        viewers: viewers.filter((viewer) => names.has(viewer.typeId)).map(named),
      };
    },
  );

  /**
   * Take a claim off a field somebody left held.
   *
   * The reason this exists: since B44 a *drafted* field renews its claim for
   * as long as the editor stays open, so a form left open over lunch holds a
   * field indefinitely — the TTL never gets a chance to expire it. That is
   * the price of not losing anybody's uncommitted work, and this is its
   * counterweight.
   *
   * The broadcast carries the holder so their own client can disarm the
   * draft: locks are advisory, and a release that only freed the field would
   * let the original holder's pending save land on top of whoever picked the
   * field up next — exactly the clobber B44 removed.
   */
  app.delete(
    "/workspaces/:workspaceId/applications/:appId/entries/:entryId/fields/:fieldId/lock/force",
    { preHandler: requireCapability("app.edit") },
    async (request, reply) => {
      const { workspaceId, appId, entryId, fieldId } = request.params as {
        workspaceId: string;
        appId: string;
        entryId: string;
        fieldId: string;
      };
      const typeId = requiredTypeId(request);
      if (!typeId) return reply.code(400).send({ error: "typeId query param is required" });
      if (!(await entryInApp(workspaceId, appId, typeId, entryId)))
        return reply.code(404).send({ error: "entry not found" });
      const holderId = await forceReleaseFieldLock({ workspaceId, typeId, entryId, fieldId });
      if (holderId) {
        logAction({
          userId: currentUserId(request),
          workspaceId,
          kind: "lock.forceReleased",
          detail: { appId, typeId, entryId, fieldId, holderId },
        });
        bus.publish({
          scope: "locks",
          action: "deleted",
          workspaceId,
          appId,
          entryId,
          fieldId,
          holderId,
        });
      }
      return { released: Boolean(holderId), holderId };
    },
  );

  // ---- per-user votes (aggregate stored on the entry) -----------------------
  app.put(
    "/workspaces/:workspaceId/applications/:appId/entries/:entryId/votes/:fieldId",
    { schema: { zodBody: voteSchema } },
    async (request, reply) => {
      const { workspaceId, appId, entryId, fieldId } = request.params as {
        workspaceId: string;
        appId: string;
        entryId: string;
        fieldId: string;
      };
      const { value } = voteSchema.parse(request.body);
      const typeId = requiredTypeId(request);
      if (!typeId) return reply.code(400).send({ error: "typeId query param is required" });
      const userId = currentUserId(request);
      const role = currentRole(request);
      const { db } = await dataDbForWorkspace(workspaceId);

      const [field] = await db
        .select({
          id: types.id,
          kind: types.kind,
          name: types.name,
          config: types.config,
          storageKey: types.storageKey,
        })
        .from(types)
        .where(and(eq(types.workspaceId, workspaceId), eq(types.id, fieldId)))
        .limit(1);
      if (!field || !VOTE_KINDS.has(field.kind))
        return reply.code(400).send({ error: "not a vote field" });
      const entryTable = entryTableFor(typeId);
      const [entry] = await db
        .select({ data: entryTable.data, createdBy: entryTable.createdBy })
        .from(entryTable)
        .where(
          and(
            eq(entryTable.workspaceId, workspaceId),
            eq(entryTable.appId, appId),
            eq(entryTable.id, entryId),
          ),
        )
        .limit(1);
      if (!entry) return reply.code(404).send({ error: "entry not found" });
      // Voting is a read-action: you may vote on any record you can SEE. Enforce
      // type read-access, row-level visibility, and field read-ACL (a hidden
      // field can't be voted on). Voting across users' rows is intended, so
      // row-level WRITE is deliberately not applied here.
      const [typeNode] = await db
        .select({ config: types.config, storageKey: types.storageKey })
        .from(types)
        .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
        .limit(1);
      const typeCfg = typeNode?.config;
      if (typeAccessDenied(typeCfg, role, "read"))
        return reply.code(403).send({ error: "you don't have access to this data type" });
      if (ownRowsOnly(typeCfg, role, "read") && entry.createdBy !== userId)
        return reply.code(403).send({ error: "you don't have access to this record" });
      if (!canReadField(field as FieldRow, role))
        return reply.code(403).send({ error: "you don't have access to this field" });
      const issued = await issuedTouchRefusal(db, workspaceId, typeId, fieldId, [entryId]);
      if (issued) return reply.code(422).send({ errors: [{ message: issued }] });

      // The vote and the tally change together, under the record's lock
      // (modules/votes.ts). Locking the row first means every voter counts
      // after the one before them has written; setting one key means nothing
      // else in the record is this write's business
      // (modules/entries/versionedWrite.ts, "what it is not").
      //
      // The tally is moved by the difference between this person's old vote
      // and their new one. It used to be recounted from the votes on file,
      // which threw away any number the record had that the table did not
      // know about: an imported tally, or one an editor had corrected.
      const voter = voterKey(env.BETTER_AUTH_SECRET, workspaceId, fieldId, userId);
      const tallyKey = storageKeyOf(field);
      const total = await db.transaction(async (tx) => {
        const [locked] = await tx
          .select({ data: entryTable.data })
          .from(entryTable)
          .where(and(eq(entryTable.workspaceId, workspaceId), eq(entryTable.id, entryId)))
          .for("update");
        const mine = and(
          eq(entryVotes.workspaceId, workspaceId),
          eq(entryVotes.entryId, entryId),
          eq(entryVotes.fieldId, fieldId),
          eq(entryVotes.voter, voter),
        );
        const [before] = await tx.select({ value: entryVotes.value }).from(entryVotes).where(mine);
        await tx
          .insert(entryVotes)
          .values({ workspaceId, entryId, fieldId, voter, value })
          .onConflictDoUpdate({
            target: [
              entryVotes.workspaceId,
              entryVotes.entryId,
              entryVotes.fieldId,
              entryVotes.voter,
            ],
            set: { value, updatedAt: new Date() },
          });
        const stored = (locked?.data as Record<string, unknown> | undefined)?.[tallyKey];
        const counted = movedTally(stored, before?.value ?? 0, value);
        await tx
          .update(entryTable)
          .set({
            data: sql`jsonb_set(${entryTable.data}, ARRAY[${tallyKey}], ${JSON.stringify(counted)}::jsonb)`,
            updatedAt: new Date(),
          })
          .where(and(eq(entryTable.workspaceId, workspaceId), eq(entryTable.id, entryId)));
        return counted;
      });
      bus.publish({
        scope: "entries",
        action: "updated",
        workspaceId,
        appId,
        typeId,
        id: entryId,
      });
      scheduleRecompute({ db }, registry, { workspaceId, appId, typeId, entryId });
      return { total, myVote: value };
    },
  );

  /**
   * What I have voted on this record, by field (B105).
   *
   * Mine only. There is no route that says what anybody else voted, and the
   * table could not answer one: it holds a key per voter that only the voter's
   * own request can reproduce (modules/votes.ts). That is also how this one
   * works — every vote on the record is read, and the ones whose key is mine
   * are returned.
   */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/entries/:entryId/votes",
    async (request, reply) => {
      const { workspaceId, appId, entryId } = request.params as {
        workspaceId: string;
        appId: string;
        entryId: string;
      };
      const typeId = requiredTypeId(request);
      if (!typeId) return reply.code(400).send({ error: "typeId query param is required" });
      const userId = currentUserId(request);
      const role = currentRole(request);
      const { db } = await dataDbForWorkspace(workspaceId);
      const entryTable = entryTableFor(typeId);
      const [entry] = await db
        .select({ createdBy: entryTable.createdBy })
        .from(entryTable)
        .where(
          and(
            eq(entryTable.workspaceId, workspaceId),
            eq(entryTable.appId, appId),
            eq(entryTable.id, entryId),
          ),
        )
        .limit(1);
      if (!entry) return reply.code(404).send({ error: "entry not found" });
      // The same people who may vote on a record may ask what they voted.
      const [typeNode] = await db
        .select({ config: types.config })
        .from(types)
        .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
        .limit(1);
      if (typeAccessDenied(typeNode?.config, role, "read"))
        return reply.code(403).send({ error: "you don't have access to this data type" });
      if (ownRowsOnly(typeNode?.config, role, "read") && entry.createdBy !== userId)
        return reply.code(403).send({ error: "you don't have access to this record" });

      const cast = await db
        .select({ fieldId: entryVotes.fieldId, voter: entryVotes.voter, value: entryVotes.value })
        .from(entryVotes)
        .where(and(eq(entryVotes.workspaceId, workspaceId), eq(entryVotes.entryId, entryId)));
      const mine: Record<string, number> = {};
      for (const vote of cast) {
        if (vote.voter === voterKey(env.BETTER_AUTH_SECRET, workspaceId, vote.fieldId, userId)) {
          mine[vote.fieldId] = vote.value;
        }
      }
      return mine;
    },
  );

  // ---- bulk operations -------------------------------------------------------
  app.post(
    "/workspaces/:workspaceId/applications/:appId/entries/bulk-update",
    { schema: { zodBody: bulkUpdateSchema } },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const body = bulkUpdateSchema.parse(request.body);
      const { db } = await dataDbForWorkspace(workspaceId);
      const access = await selectionAccess(
        db,
        { workspaceId, appId, typeId: body.typeId },
        { role: currentRole(request), userId: currentUserId(request) },
        "write",
      );
      if (access.denied)
        return reply.code(403).send({ error: "you don't have permission to edit this data type" });
      const table = entryTableFor(body.typeId);
      const readRows = (ids: string[]) =>
        db
          .select({ entry: table, version: rowVersion(table) })
          .from(table)
          .where(and(...access.scope, inArray(table.id, ids)));
      const rows = await readRows(body.ids);

      // One table, so one field list — the per-row lookup the shared table
      // needed is gone along with the type column.
      const { fields } = access;
      // One table, so one set of rules too — loaded before the loop rather
      // than per row.
      const rules = await writeRulesOf(db, workspaceId, body.typeId);
      let updated = 0;
      const written: RecomputeEvent[] = [];
      const errors: { id: string; messages: string[] }[] = [];
      for (const first of rows) {
        const id = first.entry.id;
        // A bulk update over a hundred rows takes long enough for somebody
        // to edit one of them meanwhile, and each row is written whole. So
        // each lands only on the version of the row it was merged onto, and
        // is merged again onto the new one if that has moved
        // (modules/entries/versionedWrite.ts). The first attempt uses the
        // row as the batch read it; a second one reads it again.
        const outcome = await redoWhileChanged(async (attempt) => {
          const current = attempt === 0 ? first : (await readRows([id]))[0];
          // Deleted meanwhile: nothing to update, and not an error either.
          if (!current) return { messages: null, before: null, merged: null };
          const row = current.entry;
          const aclErrors = [
            ...lockedFieldErrors(
              fields,
              fromStorage(fields, row.data),
              body.data,
              currentRole(request),
            ),
            ...readOnlyFieldErrors(fields, fromStorage(fields, row.data), body.data),
          ];
          if (aclErrors.length > 0) {
            return {
              messages: aclErrors.map((error) => error.message),
              before: null,
              merged: null,
            };
          }
          const merged = prepareEntryData(
            fields,
            { ...fromStorage(fields, row.data), ...body.data },
            registry,
            // The workspace's zone: a collaborative edit arrives from the
            // browser's form, which has already turned any wall clock into an
            // instant, and the socket carries no zone of the writer's.
            {
              isCreate: false,
              zone: await resolveScopeZone(workspaceId),
              workspaceZone: await resolveScopeZone(workspaceId),
            },
          );
          const validation = validateEntryData(fields, merged, registry, rules);
          if (validation.length > 0) {
            return {
              messages: validation.map((error) => error.message),
              before: null,
              merged: null,
            };
          }
          // Atomic unique check + update, same pattern as the single-entry
          // route — a bulk edit setting the same value across many rows must
          // be caught exactly like any other write, not silently exempted.
          const written = await db.transaction(async (tx) => {
            const errs = await enforceUniqueInTx(
              tx,
              workspaceId,
              body.typeId,
              fields,
              merged,
              row.id,
            );
            if (errs.length > 0) return errs;
            // Aggregate rules ride the same per-row transaction — a bulk edit
            // rewriting amounts across a posted group is still a write to it.
            const aggErrs = await aggregateRuleErrors(
              tx,
              workspaceId,
              { typeId: body.typeId, entryId: row.id, parentId: row.parentId, data: merged },
              registry,
            );
            if (aggErrs.length > 0) return aggErrs;
            const periodErrs = await periodLockErrors(tx, workspaceId, {
              typeId: body.typeId,
              entryId: row.id,
              parentId: row.parentId,
              data: merged,
              storedData: fromStorage(fields, row.data),
            });
            if (periodErrs.length > 0) return periodErrs;
            const landed = await tx
              .update(table)
              .set({ data: toStorage(fields, merged), updatedAt: new Date() })
              .where(
                and(
                  eq(table.workspaceId, workspaceId),
                  eq(table.id, row.id),
                  atVersion(table, current.version),
                ),
              )
              .returning({ id: table.id });
            return landed.length > 0 ? [] : CHANGED_MEANWHILE;
          });
          if (written === CHANGED_MEANWHILE) return CHANGED_MEANWHILE;
          if (written.length > 0) {
            return { messages: written.map((error) => error.message), before: null, merged: null };
          }
          return { messages: [] as string[], before: row.data, merged };
        });
        if (outcome === CHANGED_MEANWHILE) {
          errors.push({
            id,
            messages: ["this record kept changing while it was being saved — try again"],
          });
          continue;
        }
        if (outcome.messages === null) continue;
        if (outcome.messages.length > 0 || !outcome.merged) {
          errors.push({ id, messages: outcome.messages });
          continue;
        }
        recordEntryHistory(db, {
          workspaceId,
          entryId: id,
          typeId: body.typeId,
          action: "updated",
          data: outcome.before,
          changedBy: currentUserId(request),
        });
        // A bulk edit can set a richtext field across many rows, so the same
        // index the single-record route maintains is maintained here. A rule
        // kept by one write path and not the other is a rule you get around by
        // ticking two boxes — the same reasoning as the cardinality floor above.
        await indexLinks(
          db,
          { workspaceId, appId, entryId: id, typeId: body.typeId },
          referencesInData(toStorage(fields, outcome.merged)),
        );
        written.push({
          workspaceId,
          appId,
          typeId: body.typeId,
          entryId: id,
          before: outcome.before ?? undefined,
        });
        updated++;
      }
      bus.publish({ scope: "entries", action: "updated", workspaceId, appId });
      scheduleRecompute({ db }, registry, written);
      return reply.send({ updated, failed: errors.length, errors: errors.slice(0, 20) });
    },
  );

  app.post(
    "/workspaces/:workspaceId/applications/:appId/entries/bulk-delete",
    { schema: { zodBody: bulkDeleteSchema } },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const body = bulkDeleteSchema.parse(request.body);
      const { db } = await dataDbForWorkspace(workspaceId);
      const access = await selectionAccess(
        db,
        { workspaceId, appId, typeId: body.typeId },
        { role: currentRole(request), userId: currentUserId(request) },
        "write",
      );
      if (access.denied)
        return reply
          .code(403)
          .send({ error: "you don't have permission to delete from this data type" });
      const table = entryTableFor(body.typeId);

      // The cardinality floor applies here too. A rule enforced by the
      // single-record delete and not by the bulk one is a rule you get around
      // by ticking two boxes.
      const doomed = await db
        .select({ id: table.id, parentId: table.parentId, data: table.data })
        .from(table)
        .where(and(...access.scope, inArray(table.id, body.ids)));
      // A settled record cannot be bulk-deleted either; lines settle with
      // their parent. Direct deletes only, like the cardinality floor below.
      const periodRefused = await periodDeleteRefusal(db, workspaceId, body.typeId, doomed);
      if (periodRefused) return reply.code(422).send({ errors: [{ message: periodRefused }] });
      const removing = new Map<string, number>();
      for (const row of doomed)
        if (row.parentId) removing.set(row.parentId, (removing.get(row.parentId) ?? 0) + 1);
      if (removing.size > 0) {
        const [childType] = await db
          .select({ name: types.name, config: types.config })
          .from(types)
          .where(and(eq(types.workspaceId, workspaceId), eq(types.id, body.typeId)))
          .limit(1);
        const tooFew = childType
          ? await removeChildrenRefusal(
              db,
              workspaceId,
              { id: body.typeId, name: childType.name, config: childType.config },
              removing,
            )
          : null;
        if (tooFew) return reply.code(422).send({ errors: [{ message: tooFew }] });

        // Aggregate rules: each affected group must still balance without
        // the rows this delete takes from it.
        const removingIds = new Map<string, string[]>();
        for (const row of doomed)
          if (row.parentId)
            removingIds.set(row.parentId, [...(removingIds.get(row.parentId) ?? []), row.id]);
        const unbalanced = await deleteAggregateErrors(
          db,
          workspaceId,
          body.typeId,
          removingIds,
          registry,
        );
        if (unbalanced) return reply.code(422).send({ errors: [{ message: unbalanced }] });
      }

      const deleted = await db
        .delete(table)
        .where(and(...access.scope, inArray(table.id, body.ids)))
        .returning({ id: table.id, data: table.data });
      for (const gone of deleted) {
        recordEntryHistory(db, {
          workspaceId,
          entryId: gone.id,
          typeId: body.typeId,
          action: "deleted",
          data: gone.data,
          changedBy: currentUserId(request),
        });
        // The files the row held are now unreachable. Marked rather than
        // deleted: the snapshot above can be rolled back, so the sweep waits
        // out a grace period first.
        markOrphans(workspaceId, fileUrlsIn(gone.data));
      }
      const goneIds = deleted.map((gone) => gone.id);
      await forgetEntryLinks(db, workspaceId, goneIds);
      await forgetComments(db, workspaceId, goneIds);
      bus.publish({ scope: "entries", action: "deleted", workspaceId, appId });
      scheduleRecompute(
        { db },
        registry,
        deleted.map((gone) => ({
          workspaceId,
          appId,
          typeId: body.typeId,
          entryId: gone.id,
          before: gone.data,
        })),
      );
      return { deleted: deleted.length };
    },
  );

  /**
   * Bulk email (legacy editEmailSend): templated per entry, sent to its email
   * field. When the app has its own SMTP configured (M22), mails go through
   * that server AS the acting user (their name/address, reply-to them) with a
   * self-copy confirmation — the legacy CRM-style customer emailing. Without
   * app SMTP it falls back to the platform transport.
   */
  app.post(
    "/workspaces/:workspaceId/applications/:appId/entries/email",
    { schema: { zodBody: emailSchema } },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const body = emailSchema.parse(request.body);
      const { db } = await dataDbForWorkspace(workspaceId);
      const access = await selectionAccess(
        db,
        { workspaceId, appId, typeId: body.typeId },
        { role: currentRole(request), userId: currentUserId(request) },
        "read",
      );
      if (access.denied)
        return reply.code(403).send({ error: "you don't have access to this data type" });
      const table = entryTableFor(body.typeId);
      const rows = await db
        .select()
        .from(table)
        .where(and(...access.scope, inArray(table.id, body.ids)));

      const { fields } = access;
      const named = [body.emailFieldId, ...body.fileFieldIds];
      const unusable = named.find(
        (id) => !fields.some((field) => field.id === id) || !access.canRead(id),
      );
      if (unusable) return reply.code(400).send({ error: `no field ${unusable} on this table` });
      if (body.grouped && !repeats(body.body))
        // Refused, because the email would be about its first record and say
        // nothing of the others it stands for.
        return reply.code(400).send({
          error: "one email for several records needs {{#each}} … {{/each}} around what to repeat",
        });

      const order = new Map(body.ids.map((id, index) => [id as string, index]));
      const chosen = [...rows].sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
      const { mails: composed, skipped } = composeRecordMails({
        ...body,
        // Scrubbed: a placeholder naming a field this role cannot see would
        // otherwise mail its value to whatever address the role can write.
        records: chosen.map((row) => access.scrub(fromStorage(fields, row.data))),
        fields,
        registry,
        zone: await resolveScopeZone(workspaceId),
      });
      const mails: AppMail[] = composed.map(({ files, about: _about, ...mail }) => ({
        ...mail,
        ...(files.length > 0 ? { attachments: () => readMailFiles(workspaceId, files) } : {}),
      }));

      /** B168: each message on the timeline of the records it was about. */
      const keep = (outcomeOf: (index: number) => Pick<SentAboutEntries, "status" | "error">) =>
        recordEntryEmails(
          db,
          { workspaceId, appId, typeId: body.typeId, sentBy: currentUserId(request) },
          composed.map((mail, index) => ({
            entryIds: mail.about.map((position) => chosen[position]!.id),
            recipient: mail.to,
            subject: mail.subject,
            body: mail.text,
            files: mail.files.map((file) => file.name),
            ...outcomeOf(index),
          })),
        );

      const [application] = await db
        .select({ smtp: applications.smtp })
        .from(applications)
        .where(and(eq(applications.workspaceId, workspaceId), eq(applications.id, appId)))
        .limit(1);
      const smtp = application && asAppSmtp(application.smtp);

      if (smtp) {
        const [sender] = await controlDb
          .select({ name: controlSchema.users.name, email: controlSchema.users.email })
          .from(controlSchema.users)
          .where(eq(controlSchema.users.id, currentUserId(request)))
          .limit(1);
        if (!sender) return reply.code(400).send({ error: "user not found" });
        if (mails.length > 0) {
          // Legacy behavior: a discreet self-copy closes the batch.
          mails.push({
            to: sender.email,
            subject: `[copy] ${body.subject}`,
            text: `Copy of the email sent to ${mails.length} recipient(s):\n\n${body.body}`,
          });
        }
        try {
          const { sent, errors } = await sendViaAppSmtp(smtp, sender, mails);
          await keep((index) => {
            const failed = errors.find((error) => error.index === index);
            return failed ? { status: "failed", error: failed.message } : { status: "sent" };
          });
          return {
            sent,
            skipped,
            failed: errors.length,
            errors: errors.slice(0, 10),
            via: "app-smtp",
          };
        } catch (error) {
          return reply
            .code(502)
            .send({ error: error instanceof Error ? error.message : String(error) });
        }
      }

      let sent = 0;
      const errors: { to: string; message: string }[] = [];
      const outcomes: Pick<SentAboutEntries, "status" | "error">[] = [];
      for (const { attachments, ...mail } of mails) {
        // One that fails is reported and the rest still go: this used to throw
        // out of the loop, leaving nobody able to say which had been sent.
        try {
          const status = await sendMail({
            ...mail,
            ...(attachments ? { attachments: await attachments() } : {}),
          });
          outcomes.push({ status });
          sent++;
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          outcomes.push({ status: "failed", error: message });
          errors.push({ to: mail.to, message });
        }
      }
      await keep((index) => outcomes[index]!);
      return {
        sent,
        skipped,
        failed: errors.length,
        errors: errors.slice(0, 10),
        via: "platform",
      };
    },
  );
}
