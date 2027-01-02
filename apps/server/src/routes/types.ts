import {
  createTypeSchema,
  dataSchema,
  isEntryHoldingKind,
  OBJECT_KIND,
  PAGE_KIND,
  scopedCapabilities,
  typeSchema,
  updateTypeSchema,
} from "@simitless/core";
import {
  type CalculationConfig,
  evaluateFormulaTraced,
  normalizeCalculationConfig,
  readFormulaAst,
} from "@simitless/field-calculation";
import { isDynamicDefault } from "@simitless/plugin-sdk";
import { and, asc, desc, eq, ne, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireAppAccess } from "../auth/appAccess";
import {
  currentRole,
  currentUserId,
  hasCapability,
  requireCapability,
  requireUser,
  requireWorkspaceMember,
} from "../auth/session";
import type { DataDb } from "../db/routing";
import { dataDbForWorkspace } from "../db/routing";
import { appLockGuard } from "../modules/appLock";
import { logAction, recordEntryHistory, schemaActionKind } from "../modules/audit";
import { markOrphans } from "../modules/orphanObjects";
import { fileUrlsIn } from "../modules/storageKeys";
import { recordConfigHistory } from "../modules/configHistory";
import { redactTypeSecrets } from "../modules/typeSecrets";
import { scrubEntryData } from "../modules/entries/acl";
import { needsComputeContext, resolveComputeContext } from "../modules/entries/computeContext";
import {
  collectOptionItems,
  convertValue,
  emptyStats,
  OPTION_SEEDED_KINDS,
  survivingConfig,
  tallyConversion,
  FILE_KINDS,
  UNCONVERTIBLE_KINDS,
} from "../modules/entries/convertKind";
import { entryTableFor, forgetEntryTable } from "../modules/entries/entryTable";
import {
  dropFieldIndexes,
  indexStatesOf,
  isIndexRequested,
  scheduleDropFieldIndexes,
  scheduleFieldIndexes,
} from "../modules/entries/fieldIndexes";
import { issuedFieldRefusal } from "../modules/entries/issued";
import { issueStorageKey } from "../modules/entries/issueStorageKey";
import { codeFields } from "../modules/entries/lookup";
import { scanConfigImpact } from "../modules/entries/issues";
import { entryReadAccess } from "../modules/entries/read";
import { dropSequenceCounters } from "../modules/entries/sequence";
import { fromStorage, storageKeyOf, toStorage } from "../modules/entries/storageEncoding";
import { createTypeTable, dropTypeTable } from "../modules/entries/typeTables";
import type { FieldRow } from "../modules/entries/validate";
import { registry } from "../plugins";
import { bus } from "../realtime";
import { pinsOf } from "../modules/entries/prepare";
import { resolveScopeZone } from "../modules/requestZone";

const { types } = dataSchema;

/** A representative value per field kind, for tracing without a real record. */
function dummyValueFor(kind: string): unknown {
  if (
    ["number", "money", "slider", "rating", "duration", "cumulvote", "voting", "order"].includes(
      kind,
    )
  )
    return 1;
  if (["checkbox", "toggle", "checkicon", "boolean"].includes(kind)) return true;
  if (kind === "date") return "2026-01-01";
  // B35: a datetime is a stored instant, so a trace run against dummy data
  // has to see one — a bare date is a shape the field never actually holds.
  if (kind === "datetime") return "2026-01-01T00:00:00.000Z";
  return "sample";
}

async function fieldRowsOf(db: DataDb, workspaceId: string, typeId: string): Promise<FieldRow[]> {
  return db
    .select({
      id: types.id,
      kind: types.kind,
      name: types.name,
      config: types.config,
      storageKey: types.storageKey,
    })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.parentId, typeId))) as Promise<
    FieldRow[]
  >;
}

const traceBodySchema = z.object({
  formula: z.string().max(10_000).optional(),
  tree: z.unknown().optional(),
  entryId: z.string().optional(),
});

const convertBodySchema = z.object({
  kind: z.string().min(1),
  dryRun: z.boolean().default(false),
  /** M59 P2 per-conversion args (legacy format/joint/radix). */
  args: z
    .object({
      decimalComma: z.boolean().optional(),
      separator: z.string().min(1).max(10).optional(),
      radix: z.number().int().min(2).max(36).optional(),
    })
    .optional(),
});

/** Schema mutation (create/edit/remove tables & fields) is an admin capability. */
const requireSchemaEdit = { preHandler: requireCapability("schema.edit") };

/**
 * Validate a field's configured `defaultValue` against its own kind at
 * save time. Otherwise a wrong-typed default (e.g. "Unknown" on a number
 * field) is stored happily and then makes EVERY create that omits the field
 * fail validation. Returns an error message when the default is invalid, or
 * null when it's absent/valid.
 */
function invalidDefaultValue(kind: string, config: unknown): string | null {
  const cfg = (config ?? {}) as { defaultValue?: unknown };
  if (cfg.defaultValue === undefined || cfg.defaultValue === null) return null;
  // "today" on a date, "current" on a user field (B89): not a value of the
  // kind, and not meant to be — it becomes one when a record is made.
  if (isDynamicDefault(kind, cfg.defaultValue)) return null;
  const plugin = registry.getFieldType(kind);
  if (!plugin) return null; // object/container nodes have no default semantics
  const raw: unknown = cfg.defaultValue;
  // Whether the default is a value of its kind does not depend on where it is
  // read, so any zone answers. It is stored as typed, and read in the zone of
  // each create that uses it.
  const normalized: unknown = plugin.normalize
    ? plugin.normalize(raw as never, cfg as never, { zone: "UTC" })
    : raw;
  const result = plugin.validate(normalized as never, cfg as never);
  return result.ok ? null : (result.message ?? "invalid default value");
}

/**
 * Store a calculation field's formula in its canonical form: the JSON tree.
 *
 * A formula authored as text (this editor, an AI suggestion, an import) is
 * parsed here so that it lands in the same shape as one built graphically.
 * Without this, which field holds the formula would depend on which editor
 * wrote it last, and the two would drift.
 *
 * Parsing here also means a syntax error is a 400 at save time instead of an
 * `#ERR:` on every row of the table afterwards.
 */
function normalizedConfig(kind: string, config: unknown): { config: unknown; error?: string } {
  if (config === null || typeof config !== "object") return { config };
  try {
    if (kind === "calculation") {
      return { config: normalizeCalculationConfig(config as CalculationConfig) };
    }
    if (kind === "enrichment") {
      // The enrichment field's inputs are formulas with the same storage rules.
      const cfg = config as {
        input?: CalculationConfig;
        inputs?: Record<string, CalculationConfig>;
      };
      let next = cfg as Record<string, unknown>;
      if (cfg.input && typeof cfg.input === "object") {
        next = { ...next, input: normalizeCalculationConfig(cfg.input) };
      }
      if (cfg.inputs && typeof cfg.inputs === "object") {
        next = {
          ...next,
          inputs: Object.fromEntries(
            Object.entries(cfg.inputs).map(([name, formula]) => [
              name,
              formula && typeof formula === "object"
                ? normalizeCalculationConfig(formula)
                : formula,
            ]),
          ),
        };
      }
      return { config: next };
    }
    return { config };
  } catch (error) {
    return { config, error: error instanceof Error ? error.message : String(error) };
  }
}

export default async function typeRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);
  app.addHook("preHandler", requireAppAccess);
  app.addHook("preHandler", appLockGuard("schema"));

  app.get(
    "/workspaces/:workspaceId/applications/:appId/types",
    {
      schema: {
        summary: "List an app's schema tree",
        description:
          'Every node of the app: tables (`kind: "object"`, `parentId: null`), their ' +
          "fields, and nested sub-tables. A field's `parentId` is the table it belongs to.",
        zodResponse: { 200: z.array(typeSchema) },
      },
    },
    async (request) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const connection = await dataDbForWorkspace(workspaceId);
      const { db } = connection;
      const rows = await db
        .select()
        .from(types)
        .where(and(eq(types.workspaceId, workspaceId), eq(types.appId, appId)))
        .orderBy(asc(types.sortOrder), asc(types.createdAt));
      // Every member who can open the app reads this tree; only the people who
      // could mint a table's create link or inbound hook may read its secret
      // (modules/typeSecrets.ts). Per table, since the grant can be.
      const mayManage = (typeId: string) =>
        hasCapability(request, "schema.edit") ||
        scopedCapabilities(request.scopedGrants, { appId, typeIds: [typeId] }).has("schema.edit");
      return redactTypeSecrets(rows, mayManage);
    },
  );

  /**
   * B15 — open the record carrying this code.
   *
   * Legacy's direct access, and the workflow an inventory app is built around:
   * point the scanner at the label, get the record. What it adds over the
   * list's own search is the *absence* of steps — no field to pick, no
   * operator, no result list to read.
   *
   * **Exact match, and never a partial one.** A scan that half-matched and
   * opened the wrong asset is worse than one that found nothing, because the
   * person acts on what opens. `codeFields` decides where to look; see that
   * module for why that is derived from the schema rather than configured.
   *
   * The reader's own access decides what can be found: the type's ACL refuses
   * outright, and row-level ownership means somebody who may only see their own
   * records gets "no match" for a code belonging to somebody else's — which is
   * the same answer they would get if the record did not exist, and is meant
   * to be.
   */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/types/:typeId/lookup",
    {
      schema: {
        summary: "Find one record by a scanned or typed code",
        zodResponse: {
          200: z.object({ entryId: z.string().nullable(), typeId: z.string() }),
        },
      },
    },
    async (request, reply) => {
      const { workspaceId, appId, typeId } = request.params as {
        workspaceId: string;
        appId: string;
        typeId: string;
      };
      const { code } = request.query as { code?: string };
      if (!code || code.trim() === "")
        return reply.code(400).send({ error: "code query param is required" });

      const { db } = await dataDbForWorkspace(workspaceId);
      const [type] = await db
        .select({ id: types.id, config: types.config })
        .from(types)
        .where(
          and(eq(types.workspaceId, workspaceId), eq(types.appId, appId), eq(types.id, typeId)),
        )
        .limit(1);
      if (!type) return reply.code(404).send({ error: "type not found" });

      const fields = await fieldRowsOf(db, workspaceId, typeId);
      const access = entryReadAccess(
        typeId,
        type.config,
        fields,
        currentRole(request),
        currentUserId(request) ?? "",
      );
      if (access.denied)
        return reply.code(403).send({ error: "you don't have permission to read this data type" });

      const candidates = codeFields(fields);
      if (candidates.length === 0) return { entryId: null, typeId };

      // One statement over one table: the candidates are all columns of the
      // same JSONB blob, so this is an OR rather than a query per field.
      const table = entryTableFor(typeId);
      const wanted = code.trim();
      const [row] = await db
        .select({ id: table.id })
        .from(table)
        .where(
          and(
            eq(table.workspaceId, workspaceId),
            eq(table.appId, appId),
            ...access.rowConditions,
            sql`(${sql.join(
              candidates.map((field) => sql`${table.data}->>${storageKeyOf(field)} = ${wanted}`),
              sql` OR `,
            )})`,
          ),
        )
        .limit(1);
      return { entryId: row?.id ?? null, typeId };
    },
  );

  /**
   * Indexing state per field, for the field editor (§5).
   *
   * Its own endpoint rather than a column on the types listing: that listing is
   * on every page load, and this is a catalog query only the editor needs. Read
   * straight from Postgres, so "indexing…" is what is actually happening rather
   * than a flag someone remembered to set.
   */
  app.get("/workspaces/:workspaceId/applications/:appId/field-indexes", async (request) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const connection = await dataDbForWorkspace(workspaceId);
    const fields = await connection.db
      .select({ id: types.id })
      .from(types)
      .where(
        and(
          eq(types.workspaceId, workspaceId),
          eq(types.appId, appId),
          ne(types.kind, OBJECT_KIND),
          ne(types.kind, PAGE_KIND),
        ),
      );
    const states = await indexStatesOf(
      connection.sql,
      connection.schema,
      fields.map((field) => field.id),
    );
    return Object.fromEntries(states);
  });

  app.post(
    "/workspaces/:workspaceId/applications/:appId/types",
    {
      ...requireSchemaEdit,
      schema: {
        summary: "Add a table or a field",
        description:
          'Omit `parentId` for a top-level table (`kind: "object"`); set it to a table id to ' +
          "add a field to that table, or to nest a sub-table.",
        zodBody: createTypeSchema,
        zodResponse: { 201: typeSchema },
      },
    },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const body = createTypeSchema.parse(request.body);

      if (!isEntryHoldingKind(body.kind) && !registry.getFieldType(body.kind)) {
        return reply.code(400).send({
          error: `unknown field kind "${body.kind}"`,
          knownKinds: [OBJECT_KIND, PAGE_KIND, ...registry.listFieldTypes().map((f) => f.kind)],
        });
      }
      const badDefault = invalidDefaultValue(body.kind, body.config);
      if (badDefault) return reply.code(400).send({ error: `default value: ${badDefault}` });
      const normalized = normalizedConfig(body.kind, body.config);
      if (normalized.error) return reply.code(400).send({ error: `formula: ${normalized.error}` });

      const connection = await dataDbForWorkspace(workspaceId);
      const { db, sql: dataSql, schema: dataSchemaName } = connection;
      // M61: a field gets a short storage key for its values in entries.data.
      // Issued from a high-water mark on the parent table rather than from the
      // current field count, so deleting a field never frees its key for the
      // next one — values orphaned in old rows would otherwise be read as the
      // new field. Tables (and M60 page containers) hold no values of their
      // own and get no key.
      const storage =
        !isEntryHoldingKind(body.kind) && body.parentId
          ? await issueStorageKey(db, workspaceId, body.parentId)
          : null;
      const [type] = await db
        .insert(types)
        .values({
          workspaceId,
          appId,
          parentId: body.parentId ?? null,
          kind: body.kind,
          name: body.name,
          config: normalized.config as typeof body.config,
          storageKey: storage,
          sortOrder: body.sortOrder,
          createdBy: currentUserId(request),
        })
        .returning();
      if (!type) throw new Error("insert returned no row");

      // A table (or an M60 page container) gets its own relation; a field does
      // not. Created after the row exists so a failed insert leaves no orphan
      // table, and before the type is announced so nothing can be told about a
      // table that has no storage.
      if (isEntryHoldingKind(type.kind)) {
        await createTypeTable(dataSql, dataSchemaName, type.id);
      } else if (type.parentId && isIndexRequested(type)) {
        // §10 Q1's second half: a maker who knows what an index is can mark the
        // field indexed up front instead of waiting for the first filter to ask.
        scheduleFieldIndexes(connection, type as FieldRow, type.parentId);
      }

      // M60 P1: a page container gets its title/body fields for free — nobody
      // configures them, so there is no maker-facing "add a field" step for a
      // notebook the way there is for a table.
      if (type.kind === PAGE_KIND) {
        for (const [index, child] of [
          { kind: "text", name: "Title" },
          { kind: "richtext", name: "Body" },
        ].entries()) {
          const childStorage = await issueStorageKey(db, workspaceId, type.id);
          await db.insert(types).values({
            workspaceId,
            appId,
            parentId: type.id,
            kind: child.kind,
            name: child.name,
            config: {},
            storageKey: childStorage,
            sortOrder: index,
            createdBy: currentUserId(request),
          });
        }
      }

      // Named per node kind ("table.created" / "field.created"), and only for
      // the node the request asked for — the page container's Title and Body
      // above are the platform's doing, and attributing them to whoever made
      // the page would put work in their activity list they never did.
      logAction({
        userId: currentUserId(request),
        workspaceId,
        kind: schemaActionKind(type.kind, "created"),
        detail: { appId, typeId: type.id, name: type.name, fieldKind: type.kind },
      });
      bus.publish({ scope: "types", action: "created", workspaceId, appId, id: type.id });
      recordConfigHistory(db, {
        workspaceId,
        appId,
        action: "type.created",
        changedBy: currentUserId(request),
      });
      return reply.code(201).send(type);
    },
  );

  app.patch(
    "/workspaces/:workspaceId/applications/:appId/types/:typeId",
    {
      ...requireSchemaEdit,
      schema: {
        summary: "Update a table or a field",
        description:
          "Partial update. A changed default or formula is validated against the field's own kind.",
        zodBody: updateTypeSchema,
        zodResponse: { 200: typeSchema },
      },
    },
    async (request, reply) => {
      const { workspaceId, appId, typeId } = request.params as {
        workspaceId: string;
        appId: string;
        typeId: string;
      };
      const body = updateTypeSchema.parse(request.body);
      const connection = await dataDbForWorkspace(workspaceId);
      const { db } = connection;
      // Validate a changed default value, and canonicalise a changed formula,
      // against the field's OWN kind — which the patch body does not carry.
      const patch: typeof body = { ...body };
      if (body.config !== undefined) {
        const [node] = await db
          .select({ kind: types.kind })
          .from(types)
          .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
          .limit(1);
        if (node) {
          const badDefault = invalidDefaultValue(node.kind, body.config);
          if (badDefault) return reply.code(400).send({ error: `default value: ${badDefault}` });
          const normalized = normalizedConfig(node.kind, body.config);
          if (normalized.error)
            return reply.code(400).send({ error: `formula: ${normalized.error}` });
          patch.config = normalized.config as typeof body.config;
        }
      }
      const [updated] = await db
        .update(types)
        .set({ ...patch, updatedBy: currentUserId(request), updatedAt: new Date() })
        .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
        .returning();
      if (!updated) return reply.code(404).send({ error: "type not found" });
      // The toggle is a config key, so it arrives through the ordinary config
      // patch — turning it on builds, turning it off drops. Both off the
      // request path; the reply does not wait on a CONCURRENTLY build.
      if (!isEntryHoldingKind(updated.kind) && updated.parentId) {
        if (isIndexRequested(updated)) {
          scheduleFieldIndexes(connection, updated as FieldRow, updated.parentId);
        } else if (body.config !== undefined) {
          scheduleDropFieldIndexes(connection, typeId);
        }
      }
      bus.publish({ scope: "types", action: "updated", workspaceId, appId, id: typeId });
      recordConfigHistory(db, {
        workspaceId,
        appId,
        action: "type.updated",
        changedBy: currentUserId(request),
      });
      return updated;
    },
  );

  /**
   * M59 field-kind conversion (legacy data/dataMigration): change a field's
   * kind and convert every stored value with it. `dryRun` previews the
   * outcome (counts + before/after samples) without writing; the real run
   * sweeps in batches, records per-row history, then flips the kind — so a
   * crash mid-sweep leaves data converted but the kind unchanged, which the
   * old kind still displays (values that already validate pass through).
   */
  /**
   * What a config edit would strand, before it is saved.
   *
   * Read-only by construction: it takes the proposed config, never stores it.
   * `modules/entries/issues.ts` explains why this is a warning rather than a
   * migration — the short version is that a config change narrows what is
   * acceptable without saying what a stranded value should become instead, and
   * that is measured rather than assumed.
   */
  app.post(
    "/workspaces/:workspaceId/applications/:appId/types/:typeId/config-impact",
    {
      ...requireSchemaEdit,
      schema: {
        summary: "Preview what a config edit would strand",
        description:
          "Answers how many stored values the proposed config would refuse, with a few " +
          "examples. Nothing is written. Bounded like the issue report: past the scan cap " +
          "`exact` is false and the count is a lower bound.",
        zodBody: z.object({ config: z.record(z.string(), z.unknown()) }),
      },
    },
    async (request, reply) => {
      const { workspaceId, typeId } = request.params as { workspaceId: string; typeId: string };
      const body = z.object({ config: z.record(z.string(), z.unknown()) }).parse(request.body);

      const { db } = await dataDbForWorkspace(workspaceId);
      const [field] = await db
        .select()
        .from(types)
        .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
        .limit(1);
      if (!field) return reply.code(404).send({ error: "field not found" });
      if (isEntryHoldingKind(field.kind) || !field.parentId)
        return reply.code(400).send({ error: "only fields hold values, not tables" });

      // The records belong to the field's own table; their values are keyed by
      // that table's storage keys.
      const parentFields = await fieldRowsOf(db, workspaceId, field.parentId);
      const table = entryTableFor(field.parentId);
      return scanConfigImpact(
        db,
        field.parentId,
        parentFields,
        field as unknown as Parameters<typeof scanConfigImpact>[3],
        body.config,
        registry,
        [eq(table.workspaceId, workspaceId)],
      );
    },
  );

  app.post(
    "/workspaces/:workspaceId/applications/:appId/types/:typeId/convert",
    {
      ...requireSchemaEdit,
      schema: {
        summary: "Convert a field to another kind",
        description:
          "With `dryRun` the conversion is only reported, not applied — the UI shows what " +
          "would change and how many values cannot be converted.",
        zodBody: convertBodySchema,
      },
    },
    async (request, reply) => {
      const { workspaceId, appId, typeId } = request.params as {
        workspaceId: string;
        appId: string;
        typeId: string;
      };
      const body = z
        .object({
          kind: z.string().min(1),
          dryRun: z.boolean().default(false),
          /** M59 P2 per-conversion args (legacy format/joint/radix). */
          args: z
            .object({
              decimalComma: z.boolean().optional(),
              separator: z.string().min(1).max(10).optional(),
              radix: z.number().int().min(2).max(36).optional(),
            })
            .optional(),
        })
        .parse(request.body);
      const connection = await dataDbForWorkspace(workspaceId);
      const { db } = connection;

      const [field] = await db
        .select()
        .from(types)
        .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
        .limit(1);
      if (!field) return reply.code(404).send({ error: "field not found" });
      if (isEntryHoldingKind(field.kind) || !field.parentId)
        return reply.code(400).send({ error: "only fields can be converted, not tables" });
      if (field.kind === body.kind)
        return reply.code(400).send({ error: "the field already has this kind" });
      const issued = await issuedFieldRefusal(db, workspaceId, field);
      if (issued) return reply.code(409).send({ error: issued });
      if (!registry.getFieldType(body.kind))
        return reply.code(400).send({ error: `unknown field kind "${body.kind}"` });
      if (UNCONVERTIBLE_KINDS.has(field.kind) || UNCONVERTIBLE_KINDS.has(body.kind))
        return reply.code(400).send({
          error:
            "computed and reference fields cannot be converted — their values aren't plain data",
        });
      // A file field converts AWAY (its `toText` is the file's name, which is
      // a reasonable thing to keep) but nothing converts INTO one: no amount
      // of text becomes an uploaded object.
      if (FILE_KINDS.has(body.kind))
        return reply
          .code(400)
          .send({ error: "a field cannot be converted into a file field — upload the files" });

      // The records being converted belong to the field's OWN table, so their
      // values are keyed by that table's storage keys — not by anything derived
      // from the field under conversion.
      const parentFields = await fieldRowsOf(db, workspaceId, field.parentId);

      const sourceConfig = (field.config ?? {}) as Record<string, unknown>;
      // The target starts from a clean config: source-kind options (select
      // choices, transforms, formats) would be nonsense under the new kind.
      // Shared generic options (required/unique/pattern/requiredIf/readOnly/
      // acl/defaultValue/indexed) survive — see `survivingConfig`.
      const targetConfig: Record<string, unknown> = survivingConfig(sourceConfig);

      const stats = emptyStats();
      const BATCH = 500;
      // Once for the conversion: a text value becoming a date & time is read
      // as the workspace's wall clock (#391).
      const conversionZone = await resolveScopeZone(workspaceId);

      // Converting into an options-validated kind: seed the options list from
      // the data first (distinct values, capped) — with an empty list every
      // value would drop, making text→select useless. Values beyond the cap
      // stay unmatched and are counted as lossy by the sweep below.
      // The values being converted all belong to the field's own table, which
      // is the only one this whole route reads or writes.
      const table = entryTableFor(field.parentId);
      const seeded = OPTION_SEEDED_KINDS[body.kind];
      if (seeded) {
        const seed = new Set<string>();
        let seedCursor = "";
        for (;;) {
          const rows = await db
            .select({ id: table.id, data: table.data })
            .from(table)
            .where(
              and(
                eq(table.workspaceId, workspaceId),
                sql`${table.data} ? ${storageKeyOf(field)}`,
                seedCursor ? sql`${table.id} > ${seedCursor}` : undefined,
              ),
            )
            .orderBy(asc(table.id))
            .limit(BATCH);
          for (const row of rows) {
            collectOptionItems(
              seed,
              registry,
              field.kind,
              sourceConfig,
              fromStorage(parentFields, row.data)[typeId],
              seeded.multi,
              conversionZone,
              body.args,
            );
          }
          if (rows.length < BATCH) break;
          seedCursor = rows[rows.length - 1]!.id;
        }
        targetConfig.options = [...seed].sort((a, b) => a.localeCompare(b));
      }

      let cursor = "";
      for (;;) {
        const rows = await db
          .select({ id: table.id, data: table.data })
          .from(table)
          .where(
            and(
              eq(table.workspaceId, workspaceId),
              sql`${table.data} ? ${storageKeyOf(field)}`,
              cursor ? sql`${table.id} > ${cursor}` : undefined,
            ),
          )
          .orderBy(asc(table.id))
          .limit(BATCH);
        for (const row of rows) {
          const data = fromStorage(parentFields, row.data);
          const before = data[typeId];
          const outcome = convertValue(
            registry,
            field.kind,
            sourceConfig,
            body.kind,
            targetConfig,
            before,
            conversionZone,
            body.args,
          );
          tallyConversion(stats, before, outcome);
          if (body.dryRun) continue;
          // Converting away from a file kind leaves every object it held
          // unreachable — the new value is text at best. Marked, not deleted:
          // the history snapshot written below can be rolled back, and the
          // sweep's grace period is what makes that safe.
          if (FILE_KINDS.has(field.kind)) markOrphans(workspaceId, fileUrlsIn(before));
          const changed = outcome.value === null ? before !== null : outcome.value !== before;
          if (!changed) continue;
          const next = { ...data };
          if (outcome.value === null) delete next[typeId];
          else next[typeId] = outcome.value;
          await db
            .update(table)
            .set({ data: toStorage(parentFields, next), updatedAt: new Date() })
            .where(and(eq(table.workspaceId, workspaceId), eq(table.id, row.id)));
          // As for every other "updated" row: the record as it was BEFORE.
          // This stored the converted record, so restoring the row gave back
          // what the conversion had made and the original value was gone,
          // the opposite of what the orphan marking above is waiting for
          // (B154).
          recordEntryHistory(db, {
            workspaceId,
            entryId: row.id,
            typeId: field.parentId,
            action: "updated",
            data: row.data,
            changedBy: currentUserId(request),
          });
        }
        if (rows.length < BATCH) break;
        cursor = rows[rows.length - 1]!.id;
      }

      if (!body.dryRun) {
        await db
          .update(types)
          .set({
            kind: body.kind,
            config: targetConfig,
            updatedBy: currentUserId(request),
            updatedAt: new Date(),
          })
          .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)));
        // M59 conversion rewrote every value, and a numeric kind indexes a
        // DIFFERENT expression than a text one — so an index built before the
        // conversion is at best stale and at worst indexes an expression no
        // query emits any more. Drop first (awaited, so the old index is gone
        // before anything can match against it), then rebuild if the field is
        // still marked indexed. This is the second half of the lifecycle legacy
        // recorded as a TODO and never wrote.
        await dropFieldIndexes(connection, typeId);
        const converted = { ...field, kind: body.kind, config: targetConfig } as FieldRow;
        if (isIndexRequested(converted)) {
          scheduleFieldIndexes(connection, converted, field.parentId);
        }
        bus.publish({ scope: "types", action: "updated", workspaceId, appId, id: typeId });
        bus.publish({ scope: "entries", action: "updated", workspaceId, appId });
        recordConfigHistory(db, {
          workspaceId,
          appId,
          action: "type.converted",
          changedBy: currentUserId(request),
        });
      }
      return {
        dryRun: body.dryRun,
        from: field.kind,
        to: body.kind,
        ...stats,
        ...(seeded ? { options: targetConfig.options } : {}),
      };
    },
  );

  /** Deleting a field keeps entry data (orphaned keys are ignored); deleting a table cascades to child fields. */
  app.delete(
    "/workspaces/:workspaceId/applications/:appId/types/:typeId",
    requireSchemaEdit,
    async (request, reply) => {
      const { workspaceId, appId, typeId } = request.params as {
        workspaceId: string;
        appId: string;
        typeId: string;
      };
      const { force } = request.query as { force?: string };
      const connection = await dataDbForWorkspace(workspaceId);
      const { db, sql: dataSql, schema: dataSchemaName } = connection;

      // `name` rides along for the activity log: after the delete there is
      // nothing left to look the id up against, so an entry saying only
      // "field.deleted <uuid>" would answer "was that me?" with a shrug.
      const [node] = await db
        .select({ kind: types.kind, name: types.name, parentId: types.parentId })
        .from(types)
        .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
        .limit(1);
      if (!node) return reply.code(404).send({ error: "type not found" });
      const issued = await issuedFieldRefusal(db, workspaceId, { id: typeId, ...node });
      if (issued) return reply.code(409).send({ error: issued });

      // Deleting a table that still holds records would leave its entries
      // orphaned (kept, but with no field definitions and unreachable). Refuse
      // unless ?force=true is passed, and then delete the records too so the
      // outcome is explicit rather than silent data rot.
      if (isEntryHoldingKind(node.kind)) {
        const table = entryTableFor(typeId);
        const [{ count } = { count: 0 }] = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(table)
          .where(eq(table.workspaceId, workspaceId));
        if (count > 0 && force !== "true") {
          return reply.code(409).send({
            error: `this table still holds ${count} record(s); pass ?force=true to delete them with the table`,
            entries: count,
          });
        }
        // No row delete when forced: the table itself goes below, which takes
        // its rows with it in one statement instead of scanning for them.
      }

      const deleted = await db
        .delete(types)
        .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
        .returning({ id: types.id });
      if (deleted.length === 0) return reply.code(404).send({ error: "type not found" });
      // The table goes with the type. Legacy recorded this exact lifecycle as
      // an unsolved TODO twice (DESIGN-STORAGE.md §2b); leaving it undone is
      // how a catalog only ever grows.
      if (isEntryHoldingKind(node.kind)) {
        // The table goes, and its indexes go with it — no separate drop needed.
        await dropTypeTable(dataSql, dataSchemaName, typeId);
        forgetEntryTable(typeId);
      } else {
        // A FIELD's indexes have nothing dropping them implicitly. This is the
        // exact lifecycle legacy stalled on ("but then need to handle field
        // type deletion", dataManager.js:42 and :80) — an index left behind
        // here would reference a field that no longer exists, and only grow.
        scheduleDropFieldIndexes(connection, typeId);
        // Same lifecycle for a sequential identifier's counter rows (B30).
        await dropSequenceCounters(workspaceId, typeId);
      }
      logAction({
        userId: currentUserId(request),
        workspaceId,
        kind: schemaActionKind(node.kind, "deleted"),
        detail: { appId, typeId, name: node.name, fieldKind: node.kind },
      });
      bus.publish({ scope: "types", action: "deleted", workspaceId, appId, id: typeId });
      recordConfigHistory(db, {
        workspaceId,
        appId,
        action: "type.deleted",
        changedBy: currentUserId(request),
      });
      return reply.code(204).send();
    },
  );

  /**
   * Per-node formula trace — the debugger behind "explain this value".
   *
   * Evaluates the posted formula (tree or text) against either a REAL entry of
   * this table (with the full cross-entry context resolved, so `backlinks()`
   * traces show the actual related rows) or, without an entryId, one row of
   * representative dummy values. Returns the value of every sub-expression,
   * keyed by node path — the same addressing the graphical builder renders.
   *
   * Schema-editor gated: it is an authoring tool, and it reads entry data
   * without the row/field ACL scrubbing of the entries routes, which is
   * acceptable exactly because schema editors are admins.
   */
  app.post(
    "/workspaces/:workspaceId/applications/:appId/types/:typeId/formula-trace",
    {
      ...requireSchemaEdit,
      schema: {
        summary: "Trace a formula",
        description:
          "Evaluates a formula against one record and returns each step, for the formula editor.",
        zodBody: traceBodySchema,
      },
    },
    async (request, reply) => {
      const { workspaceId, appId, typeId } = request.params as {
        workspaceId: string;
        appId: string;
        typeId: string;
      };
      const body = traceBodySchema.parse(request.body);

      const formula =
        body.tree !== undefined && body.tree !== null
          ? readFormulaAst(body.tree)
          : typeof body.formula === "string" && body.formula.trim() !== ""
            ? body.formula
            : null;
      if (formula === null) {
        return reply.code(400).send({ error: "provide a valid formula (tree or text)" });
      }

      const connection = await dataDbForWorkspace(workspaceId);
      const { db } = connection;
      const fields = await fieldRowsOf(db, workspaceId, typeId);

      let data: Record<string, unknown>;
      let entryId: string | null = null;
      let parentId: string | null = null;
      const table = entryTableFor(typeId);
      if (body.entryId) {
        const [row] = await db
          .select()
          .from(table)
          .where(
            and(
              eq(table.workspaceId, workspaceId),
              eq(table.appId, appId),
              eq(table.id, body.entryId),
            ),
          )
          .limit(1);
        if (!row) return reply.code(404).send({ error: "entry not found in this table" });
        // Scrubbed to the caller, not loaded raw. Schema editors are admins,
        // but `acl.read` may name `owner` — so "admin" is not "reads
        // everything", and an authoring tool that evaluates against raw data
        // would hand over exactly the columns an owner is keeping from them.
        // Hidden fields simply read as empty here, as they do everywhere else.
        data = scrubEntryData(fields, fromStorage(fields, row.data), currentRole(request));
        entryId = row.id;
        parentId = row.parentId;
      } else {
        // No entry chosen: latest row if the table has one (a REAL example
        // beats "sample" strings), else dummy values per kind.
        const [latest] = await db
          .select()
          .from(table)
          .where(and(eq(table.workspaceId, workspaceId), eq(table.appId, appId)))
          .orderBy(desc(table.updatedAt))
          .limit(1);
        if (latest) {
          data = fromStorage(fields, latest.data);
          entryId = latest.id;
          parentId = latest.parentId;
        } else {
          data = Object.fromEntries(fields.map((field) => [field.id, dummyValueFor(field.kind)]));
        }
      }

      // The posted formula may use cross-entry functions even if no saved
      // field does yet, so the DRAFT rides along in BOTH calls: the resolver
      // gates its (expensive) backlinks lookup on a field in the list actually
      // using backlinks(), and a list without the draft would skip it — the
      // trace would then show a rollup over an empty list instead of the data.
      const draftField: FieldRow = {
        id: "draft",
        kind: "calculation",
        name: "draft",
        config: typeof formula === "string" ? { formula } : { tree: formula },
      };
      const context = needsComputeContext([draftField, ...fields])
        ? await resolveComputeContext(
            db,
            workspaceId,
            typeId,
            [draftField, ...fields],
            data,
            parentId,
            entryId ? { entryId, appId } : undefined,
          )
        : undefined;

      // The workspace's zone, as the stored value is computed in: the trace
      // explains that value, so it must not answer in the asker's.
      const { value, steps } = evaluateFormulaTraced(formula, data as never, {
        ...context,
        zone: await resolveScopeZone(workspaceId),
        pins: pinsOf(fields),
      });
      return {
        value,
        steps,
        sample: { entryId, dummy: entryId === null },
      };
    },
  );
}
