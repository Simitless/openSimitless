import { randomBytes } from "node:crypto";
import { dataSchema, OBJECT_KIND, type StoredData } from "@simitless/core";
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
import { atVersion, rowVersion, WRITE_ATTEMPTS } from "../modules/entries/versionedWrite";
import { fromStorage, storageKeyOf, toStorage } from "../modules/entries/storageEncoding";
import { uniqueConstraintErrors } from "../modules/entries/unique";
import { type FieldRow, validateEntryData } from "../modules/entries/validate";
import {
  HOOK_SECRET_BYTES,
  inboundHookConfigSchema,
  inboundHookOf,
  mapPayload,
} from "../modules/inboundHooks";
import { entryQuotaError } from "../modules/quota";
import { resolveRequestZone, resolveScopeZone } from "../modules/requestZone";
import { scheduleRecompute } from "../modules/entries/recompute";
import { registry } from "../plugins";
import { recordUnattendedHistory } from "../modules/audit";
import { HISTORY_SOURCES } from "../modules/historyAuthor";
import { bus } from "../realtime";

const { types, webhooksLog } = dataSchema;

/** What the maker configures; the secret itself is never client-chosen. */
const configureSchema = inboundHookConfigSchema.omit({ secret: true });

async function tableBySecret(db: DataDb, workspaceId: string, secret: string) {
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
        sql`${types.config}->'inboundHook'->>'secret' = ${secret}`,
      ),
    )
    .limit(1);
  return table ?? null;
}

/** Inbound webhooks (backlog #4) — see modules/inboundHooks for the rationale. */
export default async function inboundHookRoutes(app: FastifyInstance) {
  // ---- management (schema.edit) -------------------------------------------
  await app.register(async (scoped) => {
    scoped.addHook("preHandler", requireUser);
    scoped.addHook("preHandler", requireWorkspaceMember);
    scoped.addHook("preHandler", requireAppAccess);

    /**
     * Mint or rotate the table's inbound hook. Rotating kills the old URL,
     * which is the revocation story: a leaked endpoint is replaced, not
     * negotiated with.
     */
    scoped.post(
      "/workspaces/:workspaceId/applications/:appId/types/:typeId/inbound-hook",
      {
        preHandler: requireCapability("schema.edit"),
        schema: {
          summary: "Mint or rotate a table's inbound webhook",
          description:
            "Returns the secret URL external systems POST to. Map incoming JSON keys " +
            "(dot-paths allowed) to field ids, and optionally name a match field so " +
            "repeated deliveries update one record instead of piling up duplicates.",
          zodBody: configureSchema,
        },
      },
      async (request, reply) => {
        const { workspaceId, appId, typeId } = request.params as {
          workspaceId: string;
          appId: string;
          typeId: string;
        };
        const body = configureSchema.parse(request.body);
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
          return reply.code(400).send({ error: "inbound hooks are minted on root tables" });

        // Every mapped target must be a field of THIS table: a mapping that
        // pointed elsewhere would write values that never render.
        const fields = await db
          .select({ id: types.id })
          .from(types)
          .where(and(eq(types.workspaceId, workspaceId), eq(types.parentId, typeId)));
        const own = new Set(fields.map((field) => field.id));
        const strays = [
          ...Object.values(body.map),
          ...(body.matchFieldId ? [body.matchFieldId] : []),
        ].filter((fieldId) => !own.has(fieldId));
        if (strays.length > 0)
          return reply
            .code(400)
            .send({ error: `not a field of this table: ${[...new Set(strays)].join(", ")}` });

        const secret = randomBytes(HOOK_SECRET_BYTES).toString("base64url");
        await db
          .update(types)
          .set({
            config: {
              ...(table.config as Record<string, unknown>),
              inboundHook: { ...body, secret },
            },
            updatedBy: currentUserId(request),
            updatedAt: new Date(),
          })
          .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)));
        recordConfigHistory(db, {
          workspaceId,
          appId,
          action: "type.inboundHook",
          changedBy: currentUserId(request),
        });
        return reply.code(201).send({ secret, url: `/api/hooks/${workspaceId}/${secret}` });
      },
    );

    /** Revoke it. The URL stops working immediately. */
    scoped.delete(
      "/workspaces/:workspaceId/applications/:appId/types/:typeId/inbound-hook",
      {
        preHandler: requireCapability("schema.edit"),
        schema: { summary: "Revoke a table's inbound webhook" },
      },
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
        delete config.inboundHook;
        await db
          .update(types)
          .set({ config, updatedBy: currentUserId(request), updatedAt: new Date() })
          .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)));
        recordConfigHistory(db, {
          workspaceId,
          appId,
          action: "type.inboundHookRevoked",
          changedBy: currentUserId(request),
        });
        return reply.code(204).send();
      },
    );
  });

  // ---- the public endpoint (the secret IS the authorisation) --------------

  /**
   * Accepts any JSON object. Mapped keys become field values; everything else
   * is ignored, so a sender adding fields to its payload never breaks the
   * integration.
   */
  app.post(
    "/hooks/:workspaceId/:secret",
    {
      schema: {
        summary: "Deliver a record through an inbound webhook",
        description:
          "Public: the secret in the URL is the authorisation. The payload is mapped to " +
          "fields by the table's configuration, then validated like any other write. " +
          "With a match field configured, a delivery whose match value already exists " +
          "updates that record instead of creating another.",
        zodBody: z.record(z.string(), z.unknown()),
      },
    },
    /**
     * `attempt` is this handler calling itself when the record it was
     * updating was written between its read and its write. A delivery lays
     * its mapped keys over the record and writes the whole record back, so
     * without that it took back whatever somebody had typed into the same
     * record while it was at work (modules/entries/versionedWrite.ts).
     */
    async function deliver(request, reply, attempt = 0): Promise<unknown> {
      const { workspaceId, secret } = request.params as { workspaceId: string; secret: string };
      const { db } = await dataDbForWorkspace(workspaceId);
      const table = await tableBySecret(db, workspaceId, secret);
      // Same answer for a wrong secret and a revoked one: a prober learns
      // nothing about which tables have hooks.
      if (!table) return reply.code(404).send({ error: "unknown or revoked hook" });
      const hook = inboundHookOf(table.config);
      if (!hook) return reply.code(404).send({ error: "unknown or revoked hook" });

      // Everything below is logged, so a maker debugging an integration can
      // see what arrived and why it was refused — the outbound log's twin.
      const log = (status: number, error?: string) =>
        void db
          .insert(webhooksLog)
          .values({
            workspaceId,
            appId: table.appId,
            workflowName: `inbound: ${table.name}`,
            url: `/api/hooks/${workspaceId}/…`,
            status,
            error: error?.slice(0, 2000) ?? null,
          })
          .catch(() => {});

      const payload = request.body;
      if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
        log(400, "payload was not a JSON object");
        return reply.code(400).send({ error: "expected a JSON object" });
      }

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

      const entryTable = entryTableFor(table.id);
      const mapped = mapPayload(payload, hook.map);
      if (Object.keys(mapped).length === 0) {
        log(422, "no mapped field was present in the payload");
        return reply
          .code(422)
          .send({ error: "none of the mapped keys were present in the payload" });
      }

      // Upsert: a match value that already exists updates that record.
      let existing: {
        id: string;
        data: StoredData;
        parentId: string | null;
        version: string;
      } | null = null;
      if (hook.matchFieldId && mapped[hook.matchFieldId] !== undefined) {
        const [found] = await db
          .select({
            id: entryTable.id,
            data: entryTable.data,
            parentId: entryTable.parentId,
            version: rowVersion(entryTable),
          })
          .from(entryTable)
          .where(
            and(
              eq(entryTable.workspaceId, workspaceId),
              sql`${entryTable.data}->>${storageKeyOf(
                fields.find((candidate) => candidate.id === hook.matchFieldId) ?? {
                  id: hook.matchFieldId,
                  storageKey: null,
                },
              )} = ${String(mapped[hook.matchFieldId])}`,
            ),
          )
          .limit(1);
        existing = found ?? null;
      }

      if (!existing) {
        const quotaError = await entryQuotaError(db, workspaceId, 1);
        if (quotaError) {
          log(403, quotaError);
          return reply.code(403).send({ error: quotaError });
        }
      }

      const merged = existing ? { ...fromStorage(fields, existing.data), ...mapped } : mapped;
      const data = prepareEntryData(fields, merged, registry, {
        isCreate: !existing,
        // A sender that says where it is gets its own today; one that does
        // not, which is nearly all of them, gets the workspace's.
        zone: await resolveRequestZone(request, workspaceId),
        workspaceZone: await resolveScopeZone(workspaceId),
      });
      const errors = validateEntryData(
        fields,
        data,
        registry,
        await writeRulesOf(db, workspaceId, table.id),
      );
      if (errors.length > 0) {
        log(422, errors.map((error) => error.message).join("; "));
        return reply.code(422).send({ errors });
      }
      const uniqueErrors = await uniqueConstraintErrors(
        db,
        workspaceId,
        table.id,
        fields,
        data,
        existing?.id,
      );
      if (uniqueErrors.length > 0) {
        log(422, uniqueErrors.map((error) => error.message).join("; "));
        return reply.code(422).send({ errors: uniqueErrors });
      }
      const aggregateErrors = await aggregateRuleErrors(
        db,
        workspaceId,
        {
          typeId: table.id,
          entryId: existing?.id ?? null,
          parentId: existing?.parentId ?? null,
          data,
        },
        registry,
      );
      if (aggregateErrors.length > 0) {
        log(422, aggregateErrors.map((error) => error.message).join("; "));
        return reply.code(422).send({ errors: aggregateErrors });
      }
      const periodErrors = await periodLockErrors(db, workspaceId, {
        typeId: table.id,
        entryId: existing?.id ?? null,
        parentId: existing?.parentId ?? null,
        data,
        storedData: existing ? fromStorage(fields, existing.data) : undefined,
      });
      if (periodErrors.length > 0) {
        log(422, periodErrors.map((error) => error.message).join("; "));
        return reply.code(422).send({ errors: periodErrors });
      }

      if (existing) {
        const landed = await db
          .update(entryTable)
          .set({ data: toStorage(fields, data), updatedAt: new Date() })
          .where(
            and(
              eq(entryTable.workspaceId, workspaceId),
              eq(entryTable.id, existing.id),
              atVersion(entryTable, existing.version),
            ),
          )
          .returning({ id: entryTable.id });
        if (landed.length === 0) {
          // Written meanwhile, or deleted — the match is looked up again, so
          // a deleted record becomes a create, as it would have been.
          if (attempt < WRITE_ATTEMPTS - 1) return deliver.call(this, request, reply, attempt + 1);
          log(409, "the record kept changing while the delivery was being saved");
          return reply
            .code(409)
            .send({ error: "this record kept changing while it was being saved — try again" });
        }
        // B154 — as for anybody's edit: the record as it was before. The
        // author is the webhook as a kind of source: it has no row of its
        // own, and the delivery acts for no session.
        recordUnattendedHistory(db, {
          workspaceId,
          entryId: existing.id,
          typeId: table.id,
          action: "updated",
          data: existing.data,
          by: HISTORY_SOURCES.inboundWebhook,
        });
        log(200);
        bus.publish({
          scope: "entries",
          action: "updated",
          workspaceId,
          appId: table.appId,
          typeId: table.id,
          id: existing.id,
        });
        scheduleRecompute({ db }, registry, {
          workspaceId,
          appId: table.appId,
          typeId: table.id,
          entryId: existing.id,
          before: existing.data,
        });
        return { ok: true, action: "updated", entryId: existing.id };
      }

      const [created] = await db
        .insert(entryTable)
        .values({
          workspaceId,
          appId: table.appId,
          data: toStorage(fields, data),
          createdBy: null,
        })
        .returning({ id: entryTable.id });
      if (created)
        recordUnattendedHistory(db, {
          workspaceId,
          entryId: created.id,
          typeId: table.id,
          action: "created",
          data: toStorage(fields, data),
          by: HISTORY_SOURCES.inboundWebhook,
        });
      log(201);
      bus.publish({
        scope: "entries",
        action: "created",
        workspaceId,
        appId: table.appId,
        typeId: table.id,
        id: created?.id,
      });
      if (created)
        scheduleRecompute({ db }, registry, {
          workspaceId,
          appId: table.appId,
          typeId: table.id,
          entryId: created.id,
        });
      return reply.code(201).send({ ok: true, action: "created", entryId: created?.id });
    },
  );
}
