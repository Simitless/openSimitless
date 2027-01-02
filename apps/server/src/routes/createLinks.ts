import { randomBytes } from "node:crypto";
import { dataSchema, entryDataSchema, OBJECT_KIND } from "@simitless/core";
import { lookOf } from "@simitless/plugin-sdk/theme";
import { and, eq, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireAppAccess } from "../auth/appAccess";
import {
  currentUserId,
  requireCapability,
  requireUser,
  requireWorkspaceMember,
} from "../auth/session";
import { type DataDb, dataDbForWorkspace } from "../db/routing";
import { recordConfigHistory } from "../modules/configHistory";
import { entryTableFor } from "../modules/entries/entryTable";
import { writeRulesOf } from "../modules/entries/constraints";
import { aggregateRuleErrors } from "../modules/entries/childAggregates";
import { periodLockErrors } from "../modules/entries/periodLock";
import { prepareEntryData } from "../modules/entries/prepare";
import { applySequences } from "../modules/entries/sequence";
import { toStorage } from "../modules/entries/storageEncoding";
import { uniqueConstraintErrors } from "../modules/entries/unique";
import { type FieldRow, validateEntryData } from "../modules/entries/validate";
import { entryQuotaError } from "../modules/quota";
import { CREATE_LINK_SECRET_BYTES } from "../modules/typeSecrets";
import { resolveRequestZone, resolveScopeZone } from "../modules/requestZone";
import { scheduleRecompute } from "../modules/entries/recompute";
import { registry } from "../plugins";
import { recordUnattendedHistory } from "../modules/audit";
import { HISTORY_SOURCES } from "../modules/historyAuthor";
import { bus } from "../realtime";

/**
 * B15 — per-type public create links (legacy `linkcreate` /
 * `?createRecord=<secret>`): a table can mint a secret URL that lets anyone
 * holding it submit ONE kind of record, without the whole app being open.
 * The classic use: a "report an issue" or "sign up here" link on a poster.
 *
 * The secret is server-minted (never client-chosen), stored in the table's
 * config, and revocable (mint again = old link dead). Submissions run the
 * same validation/quota/unique pipeline as open-app guest submissions and
 * are attributed to nobody (`createdBy: null`), exactly like legacy.
 */

const submitSchema = z.object({ data: entryDataSchema });

async function tableBySecret(db: DataDb, workspaceId: string, secret: string) {
  const { types } = dataSchema;
  const [table] = await db
    .select({
      id: types.id,
      appId: types.appId,
      name: types.name,
      config: types.config,
      storageKey: types.storageKey,
    })
    .from(types)
    .where(
      and(
        eq(types.workspaceId, workspaceId),
        eq(types.kind, OBJECT_KIND),
        sql`${types.config}->>'createLink' = ${secret}`,
      ),
    )
    .limit(1);
  return table ?? null;
}

export default async function createLinkRoutes(app: FastifyInstance) {
  const { types } = dataSchema;

  // ---- management (members with schema.edit) ------------------------------
  await app.register(async (scoped) => {
    scoped.addHook("preHandler", requireUser);
    scoped.addHook("preHandler", requireWorkspaceMember);
    scoped.addHook("preHandler", requireAppAccess);

    /** Mint (or rotate) the table's create link. Rotating kills the old URL. */
    scoped.post(
      "/workspaces/:workspaceId/applications/:appId/types/:typeId/create-link",
      { preHandler: requireCapability("schema.edit") },
      async (request, reply) => {
        const { workspaceId, appId, typeId } = request.params as {
          workspaceId: string;
          appId: string;
          typeId: string;
        };
        const { db } = await dataDbForWorkspace(workspaceId);
        const [table] = await db
          .select({
            id: types.id,
            kind: types.kind,
            parentId: types.parentId,
            config: types.config,
            storageKey: types.storageKey,
          })
          .from(types)
          .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
          .limit(1);
        if (!table || table.kind !== OBJECT_KIND || table.parentId !== null)
          return reply.code(400).send({ error: "create links are minted on root tables" });
        const secret = randomBytes(CREATE_LINK_SECRET_BYTES).toString("base64url");
        await db
          .update(types)
          .set({
            config: { ...(table.config as Record<string, unknown>), createLink: secret },
            updatedBy: currentUserId(request),
            updatedAt: new Date(),
          })
          .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)));
        recordConfigHistory(db, {
          workspaceId,
          appId,
          action: "type.createLink",
          changedBy: currentUserId(request),
        });
        return { secret, url: `/create/${workspaceId}/${secret}` };
      },
    );

    scoped.delete(
      "/workspaces/:workspaceId/applications/:appId/types/:typeId/create-link",
      { preHandler: requireCapability("schema.edit") },
      async (request, reply) => {
        const { workspaceId, appId, typeId } = request.params as {
          workspaceId: string;
          appId: string;
          typeId: string;
        };
        const { db } = await dataDbForWorkspace(workspaceId);
        const [table] = await db
          .select({ config: types.config, storageKey: types.storageKey })
          .from(types)
          .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
          .limit(1);
        if (!table) return reply.code(404).send({ error: "table not found" });
        const config = { ...(table.config as Record<string, unknown>) };
        delete config.createLink;
        await db
          .update(types)
          .set({ config, updatedBy: currentUserId(request), updatedAt: new Date() })
          .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)));
        recordConfigHistory(db, {
          workspaceId,
          appId,
          action: "type.createLinkRevoked",
          changedBy: currentUserId(request),
        });
        return reply.code(204).send();
      },
    );
  });

  // ---- public (no session; the secret IS the authorisation) ---------------

  /** The form's schema: table name + its fields. 404 for a dead secret. */
  app.get("/create-link/:workspaceId/:secret", async (request, reply) => {
    const { workspaceId, secret } = request.params as { workspaceId: string; secret: string };
    const { db } = await dataDbForWorkspace(workspaceId);
    const table = await tableBySecret(db, workspaceId, secret);
    if (!table) return reply.code(404).send({ error: "this link is not valid any more" });
    const fields = await db
      .select({
        id: types.id,
        kind: types.kind,
        name: types.name,
        config: types.config,
        storageKey: types.storageKey,
      })
      .from(types)
      .where(and(eq(types.workspaceId, workspaceId), eq(types.parentId, table.id)));
    const { applications } = dataSchema;
    const [ownerApp] = await db
      .select({ config: applications.config })
      .from(applications)
      .where(and(eq(applications.workspaceId, workspaceId), eq(applications.id, table.appId)))
      .limit(1);
    return {
      tableName: table.name,
      look: lookOf(ownerApp?.config),
      // Guests only ever WRITE here: strip config to what inputs render with,
      // and never expose computed/file plumbing beyond the field list itself.
      fields: fields.filter((field) => field.kind !== OBJECT_KIND),
    };
  });

  app.post(
    "/create-link/:workspaceId/:secret",
    { schema: { zodBody: submitSchema } },
    async (request, reply) => {
      const { workspaceId, secret } = request.params as { workspaceId: string; secret: string };
      const body = submitSchema.parse(request.body);
      const { db } = await dataDbForWorkspace(workspaceId);
      const table = await tableBySecret(db, workspaceId, secret);
      if (!table) return reply.code(404).send({ error: "this link is not valid any more" });

      const quotaError = await entryQuotaError(db, workspaceId, 1);
      if (quotaError) return reply.code(403).send({ error: quotaError });

      const fields = (await db
        .select({
          id: types.id,
          kind: types.kind,
          name: types.name,
          config: types.config,
          storageKey: types.storageKey,
        })
        .from(types)
        .where(
          and(eq(types.workspaceId, workspaceId), eq(types.parentId, table.id)),
        )) as FieldRow[];
      const data = prepareEntryData(fields, body.data, registry, {
        isCreate: true,
        zone: await resolveRequestZone(request, workspaceId),
        workspaceZone: await resolveScopeZone(workspaceId),
      });
      await applySequences(workspaceId, fields, data);
      const errors = validateEntryData(
        fields,
        data,
        registry,
        await writeRulesOf(db, workspaceId, table.id),
      );
      if (errors.length > 0) return reply.code(422).send({ errors });
      const uniqueErrors = await uniqueConstraintErrors(db, workspaceId, table.id, fields, data);
      if (uniqueErrors.length > 0) return reply.code(422).send({ errors: uniqueErrors });
      const aggregateErrors = await aggregateRuleErrors(
        db,
        workspaceId,
        { typeId: table.id, entryId: null, parentId: null, data },
        registry,
      );
      if (aggregateErrors.length > 0) return reply.code(422).send({ errors: aggregateErrors });
      const periodErrors = await periodLockErrors(db, workspaceId, {
        typeId: table.id,
        entryId: null,
        parentId: null,
        data,
      });
      if (periodErrors.length > 0) return reply.code(422).send({ errors: periodErrors });

      const entryTable = entryTableFor(table.id);
      const [created] = await db
        .insert(entryTable)
        .values({
          workspaceId,
          appId: table.appId,
          data: toStorage(fields, data),
          createdBy: null,
        })
        .returning({ id: entryTable.id });
      // B154 — a record made through a public form is in its history from
      // the start, like one a member made. The form is nobody's session and
      // has no row of its own, so it is named as a kind of source.
      if (created)
        recordUnattendedHistory(db, {
          workspaceId,
          entryId: created.id,
          typeId: table.id,
          action: "created",
          data: toStorage(fields, data),
          by: HISTORY_SOURCES.createLink,
        });
      bus.publish({
        scope: "entries",
        action: "created",
        workspaceId,
        appId: table.appId,
        typeId: table.id,
      });
      if (created)
        scheduleRecompute({ db }, registry, {
          workspaceId,
          appId: table.appId,
          typeId: table.id,
          entryId: created.id,
        });
      return reply.code(201).send({ id: created?.id, ok: true });
    },
  );
}
