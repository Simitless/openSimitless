import {
  controlSchema,
  createEntrySchema,
  dataSchema,
  filterSchema,
  filterTreeSchema,
  OBJECT_KIND,
  roleAtLeast,
  updateEntrySchema,
} from "@simitless/core";
import { and, desc, eq, getTableColumns, inArray, or, type SQL, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireAppAccess } from "../auth/appAccess";
import { currentRole, currentUserId, requireUser, requireWorkspaceMember } from "../auth/session";
import { controlDb } from "../db/control";
import { dataDbForWorkspace } from "../db/routing";
import { logAction, recordEntryHistory } from "../modules/audit";
import {
  canReadField,
  lockedFieldErrors,
  ownRowsOnly,
  readOnlyFieldErrors,
  scrubEntryData,
  typeAccessDenied,
} from "../modules/entries/acl";
import { needsComputeContext, resolveComputeContext } from "../modules/entries/computeContext";
import { collectRefIds, displayValueOf, RELATION_KINDS } from "../modules/entries/display";
import { scheduleEnrichment } from "../modules/entries/enrich";
import { translateFilters, translateFilterTree } from "../modules/entries/filters";
import { contentLangsOf, mergeI18nPatch, scrubI18n } from "../modules/entries/i18n";
import {
  decodeCursor,
  encodeCursor,
  keysetCondition,
  type SortKey,
} from "../modules/entries/keyset";
import { prepareEntryData } from "../modules/entries/prepare";
import { scheduleRecompute } from "../modules/entries/recompute";
import {
  fromStorage,
  i18nFromStorage,
  i18nToStorage,
  storageKeyOf,
  toStorage,
} from "../modules/entries/storageEncoding";
import { prefixTsquery } from "../modules/entries/tsquery";
import { enforceUniqueInTx, uniqueConstraintErrors } from "../modules/entries/unique";
import { type FieldError, type FieldRow, validateEntryData } from "../modules/entries/validate";
import { entryQuotaError } from "../modules/quota";
import { triggerWorkflows } from "../modules/workflows/engine";

const filterListSchema = z.array(filterSchema);

/** Field kinds whose JSONB value should sort numerically, not lexically. */
const NUMERIC_SORT_KINDS = new Set([
  "number",
  "money",
  "rating",
  "slider",
  "duration",
  "voting",
  "cumulvote",
  "order",
]);

import { appLockGuard } from "../modules/appLock";
import { boundedCount } from "../modules/entries/boundedCount";
import { registry } from "../plugins";
import { bus } from "../realtime";

const { entries, types } = dataSchema;

type DataDb = Awaited<ReturnType<typeof dataDbForWorkspace>>["db"];

async function fieldsOfType(db: DataDb, workspaceId: string, typeId: string): Promise<FieldRow[]> {
  return db
    .select({
      id: types.id,
      kind: types.kind,
      name: types.name,
      config: types.config,
      storageKey: types.storageKey,
    })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.parentId, typeId)));
}

/** The object type's own config (for type-level ACL, display colour, …). */
async function typeConfigOf(
  db: DataDb,
  workspaceId: string,
  typeId: string,
): Promise<Record<string, unknown>> {
  const [row] = await db
    .select({ config: types.config, storageKey: types.storageKey })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
    .limit(1);
  return (row?.config ?? {}) as Record<string, unknown>;
}

/**
 * M58: validate a translations patch against the app's declared content
 * languages and the type's fields, merging over the stored map. Returns the
 * merged map, or the refusal errors. Write ACL applies per language exactly
 * as it does to the default data — a role that may not write a field may
 * not write its translations either.
 */
async function mergedI18nOrErrors(
  db: DataDb,
  workspaceId: string,
  appId: string,
  fields: FieldRow[],
  existing: Record<string, Record<string, unknown>>,
  patch: Record<string, Record<string, unknown>>,
  role: string,
): Promise<{ i18n: Record<string, Record<string, unknown>> } | { errors: FieldError[] }> {
  const [application] = await db
    .select({ config: dataSchema.applications.config })
    .from(dataSchema.applications)
    .where(
      and(
        eq(dataSchema.applications.workspaceId, workspaceId),
        eq(dataSchema.applications.id, appId),
      ),
    )
    .limit(1);
  const langs = contentLangsOf(application?.config);
  for (const [, values] of Object.entries(patch)) {
    const aclErrors = lockedFieldErrors(fields, {}, values, role);
    if (aclErrors.length > 0) return { errors: aclErrors };
  }
  const merged = mergeI18nPatch(existing, patch, fields, registry, langs);
  if (merged.errors.length > 0) return { errors: merged.errors };
  return { i18n: merged.i18n };
}

/** Labels for a set of entries (grouped by type to reuse field lists). */
async function labelEntries(
  db: DataDb,
  workspaceId: string,
  ids: string[],
  role: string,
  userId: string,
): Promise<Record<string, string>> {
  if (ids.length === 0) return {};
  const rows = await db
    .select()
    .from(entries)
    .where(and(eq(entries.workspaceId, workspaceId), inArray(entries.id, ids)));
  const fieldsByType = new Map<string, FieldRow[]>();
  const configByType = new Map<string, unknown>();
  const labels: Record<string, string> = {};
  for (const row of rows) {
    let fields = fieldsByType.get(row.typeId);
    if (!fields) {
      fields = await fieldsOfType(db, workspaceId, row.typeId);
      fieldsByType.set(row.typeId, fields);
    }
    // The referenced record is subject to the same read controls as a direct
    // read: skip its label entirely if the role can't see the type or (under
    // row-level security) the row, and scrub field-ACL-hidden values before
    // deriving the display label. Otherwise a relation field leaks the labels
    // of admin-only types or other users' rows.
    let config = configByType.get(row.typeId);
    if (config === undefined) {
      config = await typeConfigOf(db, workspaceId, row.typeId);
      configByType.set(row.typeId, config);
    }
    if (typeAccessDenied(config, role, "read")) continue;
    if (ownRowsOnly(config, role, "read") && row.createdBy !== userId) continue;
    const visible = scrubEntryData(fields, fromStorage(fields, row.data), role);
    labels[row.id] = displayValueOf(
      fields,
      visible,
      registry,
      row.id,
      config as Record<string, unknown>,
    );
  }
  return labels;
}

async function labelUsers(userIds: string[]): Promise<Record<string, string>> {
  if (userIds.length === 0) return {};
  const rows = await controlDb
    .select({
      id: controlSchema.users.id,
      name: controlSchema.users.name,
      email: controlSchema.users.email,
    })
    .from(controlSchema.users)
    .where(inArray(controlSchema.users.id, userIds));
  return Object.fromEntries(rows.map((row) => [row.id, row.name || row.email]));
}

export default async function entryRoutes(app: FastifyInstance) {
  app.addHook("preHandler", requireUser);
  app.addHook("preHandler", requireWorkspaceMember);
  app.addHook("preHandler", requireAppAccess);
  app.addHook("preHandler", appLockGuard("data-delete", { methods: ["DELETE"] }));

  app.get("/workspaces/:workspaceId/applications/:appId/entries", async (request, reply) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const query = request.query as {
      typeId?: string;
      q?: string;
      limit?: string;
      filters?: string;
      /** How filter conditions combine: "all" (AND, default) or "any" (OR). */
      match?: string;
      /** Nested filter tree (JSON); supersedes `filters` + `match` when present. */
      filterTree?: string;
      /** Server-side sort: JSON array of { fieldId, dir: 1 | -1 }. */
      sort?: string;
      /** Server-side pagination offset (rows to skip). */
      offset?: string;
      /**
       * Opaque position from a previous page's `nextCursor`. Supersedes
       * `offset`, and stays cheap however deep the walk goes.
       */
      cursor?: string;
      parentId?: string;
      resolve?: string;
      /** B18 P2 select-all-matching: return only {ids, total} of every match. */
      idsOnly?: string;
    };
    if (!query.typeId) return reply.code(400).send({ error: "typeId query param is required" });
    const limit = Math.min(Number(query.limit) || 50, 200);

    const { db } = await dataDbForWorkspace(workspaceId);
    const typeConfig = await typeConfigOf(db, workspaceId, query.typeId);
    if (typeAccessDenied(typeConfig, currentRole(request), "read"))
      return reply.code(403).send({ error: "you don't have access to this data type" });
    const fields = await fieldsOfType(db, workspaceId, query.typeId);
    const conditions = [
      eq(entries.workspaceId, workspaceId),
      eq(entries.appId, appId),
      eq(entries.typeId, query.typeId),
    ];
    // Owner-based row permissions: members see only their own records.
    if (ownRowsOnly(typeConfig, currentRole(request), "read")) {
      conditions.push(eq(entries.createdBy, currentUserId(request)));
    }
    if (query.parentId) {
      conditions.push(eq(entries.parentId, query.parentId));
    }
    if (query.q) {
      const role = currentRole(request);
      const dataFields = fields.filter((f) => f.kind !== OBJECT_KIND);
      const readable = dataFields.filter((f) => canReadField(f, role));
      if (readable.length === dataFields.length) {
        // No hidden fields for this role: use the indexed generated tsvector.
        conditions.push(sql`search @@ websearch_to_tsquery('simple', ${query.q})`);
      } else if (readable.length === 0) {
        // Every field is hidden from this role: search can match nothing.
        conditions.push(sql`false`);
      } else {
        // The role has hidden fields. Matching the full-row tsvector would let a
        // search confirm a value in a field the role can't read (an oracle), so
        // build the match over only the readable fields at query time.
        //
        // NOTE: this expression is not indexed (the generated tsvector covers
        // the whole row), so search degrades to a scan for roles that have
        // hidden fields. Acceptable — correctness beats speed here — but if a
        // large table is searched often by such a role, add an expression index
        // for that field set.
        const parts = readable.map((f) => sql`coalesce(data->>${storageKeyOf(f)}, '')`);
        const doc = sql.join(parts, sql`, `);
        conditions.push(
          sql`to_tsvector('simple', concat_ws(' ', ${doc})) @@ websearch_to_tsquery('simple', ${query.q})`,
        );
      }
    }
    // Nested filter tree (legacy dataFilter groups) takes precedence; otherwise
    // fall back to the flat filters + match combiner.
    if (query.filterTree) {
      let tree: z.infer<typeof filterTreeSchema>;
      try {
        tree = filterTreeSchema.parse(JSON.parse(query.filterTree));
      } catch {
        return reply
          .code(400)
          .send({ error: "filterTree must be a JSON {match, conditions[]} group" });
      }
      const { condition, errors } = translateFilterTree(fields, tree, registry);
      if (errors.length > 0) return reply.code(400).send({ error: errors.join("; ") });
      if (condition) conditions.push(condition);
    } else if (query.filters) {
      let parsed: z.infer<typeof filterListSchema>;
      try {
        parsed = filterListSchema.parse(JSON.parse(query.filters));
      } catch {
        return reply
          .code(400)
          .send({ error: "filters must be a JSON array of {fieldId, op, value}" });
      }
      const { conditions: filterConditions, errors } = translateFilters(fields, parsed, registry);
      if (errors.length > 0) return reply.code(400).send({ error: errors.join("; ") });
      // Combine the filter conditions by the requested boolean: ANY = OR, else AND.
      const combined = query.match === "any" ? or(...filterConditions) : and(...filterConditions);
      if (combined) conditions.push(combined);
    }
    // Server-side sort (legacy dataSort): ORDER BY the JSONB field values.
    // Numeric-typed fields sort numerically; everything else case-insensitive.
    //
    // Built as a list of keys rather than raw ORDER BY fragments because the
    // cursor needs the same expressions: a keyset predicate that is not
    // byte-identical to the ordering it pages through returns the wrong rows.
    // One list, used twice, so they cannot drift.
    const keys: SortKey[] = [];
    if (query.sort) {
      let sortKeys: { fieldId: string; dir: number }[] = [];
      try {
        const parsed = JSON.parse(query.sort);
        if (!Array.isArray(parsed)) throw new Error("not an array");
        sortKeys = parsed;
      } catch {
        return reply.code(400).send({ error: "sort must be a JSON array of {fieldId, dir}" });
      }
      const fieldsById = new Map(fields.map((field) => [field.id, field]));
      for (const key of sortKeys) {
        const field = fieldsById.get(key.fieldId);
        if (!field) continue;
        // Cast to numeric only when the stored text is actually a number —
        // JSONB is schemaless, so one legacy/empty value would otherwise make
        // the whole `::numeric` sort throw and 500 the request.
        // The stored JSONB key, matching the filter compiler byte for byte —
        // one expression index then serves both filtering and sorting, and the
        // cursor's keyset predicate compares the same expression the ORDER BY
        // sorted on.
        const jsonKey = storageKeyOf(field);
        const numeric = NUMERIC_SORT_KINDS.has(field.kind);
        keys.push({
          expr: numeric
            ? sql`CASE WHEN (data->>${jsonKey}) ~ '^-?[0-9]*\.?[0-9]+([eE][+-]?[0-9]+)?$' THEN (data->>${jsonKey})::numeric ELSE NULL END`
            : sql`lower(data->>${jsonKey})`,
          dir: key.dir === -1 ? -1 : 1,
          type: numeric ? "numeric" : "text",
        });
      }
    }
    // Recency tiebreaker, then the id — unique and never null, so a page
    // boundary landing between equal rows can neither repeat nor skip them.
    // The cursor depends on that last key being unique.
    keys.push({ expr: sql`${entries.updatedAt}`, dir: -1, type: "timestamptz" });
    keys.push({ expr: sql`${entries.id}`, dir: -1, type: "text" });
    const orderBys: SQL[] = keys.map((key) =>
      key.dir === -1 ? sql`${key.expr} DESC NULLS LAST` : sql`${key.expr} ASC NULLS LAST`,
    );

    // Cursor paging, when asked for. `offset` still works and is unchanged —
    // the page-numbered UI depends on being able to jump, which a cursor cannot
    // do. A cursor is for walking: exports, syncs, "load more", and any client
    // reading a large table in order.
    if (query.cursor) {
      const position = decodeCursor(query.cursor, keys.length);
      // A cursor taken under one sort and replayed under another would return a
      // plausible but wrong slice. Refuse rather than answer.
      if (!position) return reply.code(400).send({ error: "cursor is not valid for this query" });
      const condition = keysetCondition(keys, position);
      if (condition) conditions.push(condition);
    }
    const offset = query.cursor ? 0 : Math.max(Number(query.offset) || 0, 0);

    // B18 P2: ids of every matching row (same access rules, filters, order) —
    // lets "select all N matching" feed the id-based bulk actions without
    // shipping row data. Own cap, far above the page-size cap.
    if (query.idsOnly === "1") {
      const cap = Math.min(Number(query.limit) || 2000, 5000);
      const [idRows, counted] = await Promise.all([
        db
          .select({ id: entries.id })
          .from(entries)
          .where(and(...conditions))
          .orderBy(...orderBys)
          .limit(cap),
        boundedCount(db, conditions),
      ]);
      return {
        ids: idRows.map((row) => row.id),
        total: counted.total ?? idRows.length,
        totalIsExact: counted.exact,
      };
    }

    const role = currentRole(request);
    // The sort-key values come back as extra columns rather than being
    // recomputed in JS: the cursor has to hold exactly what Postgres compared,
    // and `lower()` and the guarded numeric cast are not something to
    // reimplement here and hope stays identical.
    const keyColumns = Object.fromEntries(
      keys.map((key, index) => [`__k${index}`, sql<string | null>`${key.expr}`]),
    );
    const selected = await db
      .select({ ...getTableColumns(entries), ...keyColumns })
      .from(entries)
      .where(and(...conditions))
      .orderBy(...orderBys)
      .limit(limit)
      .offset(offset);

    // Only offer a next cursor when the page was full. A short page is the end
    // of the result set, and handing back a cursor there invites a client to
    // keep asking for rows that do not exist.
    const last = selected.at(-1);
    const nextCursor =
      last && selected.length === limit
        ? encodeCursor(
            keys.map((_, index) => {
              const value = (last as Record<string, unknown>)[`__k${index}`];
              return value === null || value === undefined ? null : String(value);
            }),
          )
        : null;

    const rows = selected.map((row) => {
      const { ...rest } = row as Record<string, unknown>;
      for (let index = 0; index < keys.length; index++) delete rest[`__k${index}`];
      return {
        ...rest,
        data: scrubEntryData(fields, fromStorage(fields, row.data), role),
        i18n: scrubI18n(i18nFromStorage(fields, row.i18n), fields, role),
      };
    });

    // The bare-array shape predates cursors and is what most callers still
    // read, so it stays exactly as it was; the cursor rides in a header for
    // clients that want it without changing the body's shape.
    if (query.resolve !== "refs") {
      if (nextCursor) reply.header("x-next-cursor", nextCursor);
      return rows;
    }

    // Enriched shape: resolve relation/user references to display labels.
    const { entryIds, userIds } = collectRefIds(
      fields,
      rows as { data: Record<string, unknown> }[],
    );
    // Record count for the paginator (respects the same filters/search), but
    // bounded — see boundedCount.
    const [refs, users, counted] = await Promise.all([
      labelEntries(db, workspaceId, entryIds, role, currentUserId(request)),
      labelUsers(userIds),
      boundedCount(db, conditions),
    ]);
    return {
      entries: rows,
      refs,
      users,
      total: counted.total ?? rows.length,
      totalIsExact: counted.exact,
      /** Pass back as `cursor` to get the next page; null at the end. */
      nextCursor,
    };
  });

  /** Lightweight lookup for relation pickers: [{id, label}]. */
  app.get("/workspaces/:workspaceId/applications/:appId/entries-lookup", async (request, reply) => {
    const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
    const query = request.query as { typeId?: string; q?: string };
    if (!query.typeId) return reply.code(400).send({ error: "typeId is required" });
    const { db } = await dataDbForWorkspace(workspaceId);
    // The relation picker is a read of the target type — apply its read ACL and
    // row-level security so it can't enumerate labels the role can't see.
    const lookupConfig = await typeConfigOf(db, workspaceId, query.typeId);
    if (typeAccessDenied(lookupConfig, currentRole(request), "read"))
      return reply.code(403).send({ error: "you don't have access to this data type" });
    const conditions = [
      eq(entries.workspaceId, workspaceId),
      eq(entries.appId, appId),
      eq(entries.typeId, query.typeId),
    ];
    if (ownRowsOnly(lookupConfig, currentRole(request), "read"))
      conditions.push(eq(entries.createdBy, currentUserId(request)));
    const lookupQuery = query.q ? prefixTsquery(query.q) : null;
    if (lookupQuery) conditions.push(sql`search @@ to_tsquery('simple', ${lookupQuery})`);
    const rows = await db
      .select()
      .from(entries)
      .where(and(...conditions))
      .orderBy(desc(entries.updatedAt))
      .limit(20);
    const fields = await fieldsOfType(db, workspaceId, query.typeId);
    const role = currentRole(request);
    return rows.map((row) => ({
      id: row.id,
      label: displayValueOf(
        fields,
        scrubEntryData(fields, fromStorage(fields, row.data), role),
        registry,
        row.id,
        lookupConfig,
      ),
    }));
  });

  /** Single entry (detail view). */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/entries/:entryId",
    async (request, reply) => {
      const { workspaceId, entryId } = request.params as { workspaceId: string; entryId: string };
      const { db } = await dataDbForWorkspace(workspaceId);
      const [entry] = await db
        .select()
        .from(entries)
        .where(and(eq(entries.workspaceId, workspaceId), eq(entries.id, entryId)))
        .limit(1);
      if (!entry) return reply.code(404).send({ error: "entry not found" });
      const detailConfig = await typeConfigOf(db, workspaceId, entry.typeId);
      if (typeAccessDenied(detailConfig, currentRole(request), "read"))
        return reply.code(403).send({ error: "you don't have access to this data type" });
      if (
        ownRowsOnly(detailConfig, currentRole(request), "read") &&
        entry.createdBy !== currentUserId(request)
      )
        return reply.code(403).send({ error: "you can only view records you created" });
      const fields = await fieldsOfType(db, workspaceId, entry.typeId);
      const scrubbed = {
        ...entry,
        data: scrubEntryData(fields, fromStorage(fields, entry.data), currentRole(request)),
        i18n: scrubI18n(i18nFromStorage(fields, entry.i18n), fields, currentRole(request)),
      };
      const { entryIds, userIds } = collectRefIds(fields, [
        scrubbed as { data: Record<string, unknown> },
      ]);
      const [refs, users] = await Promise.all([
        labelEntries(db, workspaceId, entryIds, currentRole(request), currentUserId(request)),
        labelUsers(userIds),
      ]);
      return { entry: scrubbed, refs, users };
    },
  );

  /** Audit trail of an entry (legacy *_history), newest first. */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/entries/:entryId/history",
    async (request) => {
      const { workspaceId, entryId } = request.params as { workspaceId: string; entryId: string };
      const { db } = await dataDbForWorkspace(workspaceId);
      const rows = await db
        .select()
        .from(dataSchema.entriesHistory)
        .where(
          and(
            eq(dataSchema.entriesHistory.workspaceId, workspaceId),
            eq(dataSchema.entriesHistory.entryId, entryId),
          ),
        )
        .orderBy(desc(dataSchema.entriesHistory.changedAt))
        .limit(50);
      const users = await labelUsers([
        ...new Set(rows.map((row) => row.changedBy).filter((id): id is string => id !== null)),
      ]);
      const typeId = rows[0]?.typeId;
      const fields = typeId ? await fieldsOfType(db, workspaceId, typeId) : [];
      const role = currentRole(request);
      return rows.map((row) => ({
        id: row.id,
        action: row.action,
        changedAt: row.changedAt,
        changedByLabel: row.changedBy ? (users[row.changedBy] ?? "?") : "system",
        data: scrubEntryData(fields, fromStorage(fields, row.data), role),
      }));
    },
  );

  /** Restore a snapshot: writes the historic data through the normal update path. */
  app.post(
    "/workspaces/:workspaceId/applications/:appId/entries/:entryId/restore/:historyId",
    async (request, reply) => {
      const { workspaceId, appId, entryId, historyId } = request.params as {
        workspaceId: string;
        appId: string;
        entryId: string;
        historyId: string;
      };
      const connection = await dataDbForWorkspace(workspaceId);
      const { db } = connection;
      const [snapshot] = await db
        .select()
        .from(dataSchema.entriesHistory)
        .where(
          and(
            eq(dataSchema.entriesHistory.workspaceId, workspaceId),
            eq(dataSchema.entriesHistory.id, historyId),
            eq(dataSchema.entriesHistory.entryId, entryId),
          ),
        )
        .limit(1);
      if (!snapshot) return reply.code(404).send({ error: "snapshot not found" });
      const [existing] = await db
        .select()
        .from(entries)
        .where(and(eq(entries.workspaceId, workspaceId), eq(entries.id, entryId)))
        .limit(1);
      if (!existing) return reply.code(404).send({ error: "entry no longer exists" });

      const fields = await fieldsOfType(db, workspaceId, existing.typeId);
      const aclErrors = lockedFieldErrors(
        fields,
        fromStorage(fields, existing.data),
        fromStorage(fields, snapshot.data),
        currentRole(request),
      );
      if (aclErrors.length > 0) return reply.code(403).send({ errors: aclErrors });
      const restored = prepareEntryData(fields, fromStorage(fields, snapshot.data), registry, {
        isCreate: false,
      });
      // Re-validate: constraints (required/pattern/unique) may have been added
      // since the snapshot, so a historic value could now be invalid.
      const restoreErrors = validateEntryData(fields, restored, registry);
      if (restoreErrors.length > 0) return reply.code(422).send({ errors: restoreErrors });
      const restoreUnique = await uniqueConstraintErrors(
        db,
        workspaceId,
        existing.typeId,
        fields,
        restored,
        entryId,
      );
      if (restoreUnique.length > 0) return reply.code(422).send({ errors: restoreUnique });
      recordEntryHistory(db, {
        workspaceId,
        entryId,
        typeId: existing.typeId,
        action: "restored",
        data: existing.data,
        changedBy: currentUserId(request),
      });
      const [updated] = await db
        .update(entries)
        .set({
          data: toStorage(fields, restored),
          updatedBy: currentUserId(request),
          updatedAt: new Date(),
        })
        .where(and(eq(entries.workspaceId, workspaceId), eq(entries.id, entryId)))
        .returning();
      bus.publish({
        scope: "entries",
        action: "updated",
        workspaceId,
        appId,
        typeId: existing.typeId,
        id: entryId,
      });
      return updated;
    },
  );

  /** Entries elsewhere that reference this one, grouped by referencing field. */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/entries/:entryId/backlinks",
    async (request, reply) => {
      const { workspaceId, appId, entryId } = request.params as {
        workspaceId: string;
        appId: string;
        entryId: string;
      };
      const { db } = await dataDbForWorkspace(workspaceId);
      const [entry] = await db
        .select({ typeId: entries.typeId })
        .from(entries)
        .where(and(eq(entries.workspaceId, workspaceId), eq(entries.id, entryId)))
        .limit(1);
      if (!entry) return reply.code(404).send({ error: "entry not found" });

      // Relation fields anywhere in this app that target this entry's table.
      const relationFields = await db
        .select({
          id: types.id,
          kind: types.kind,
          name: types.name,
          parentId: types.parentId,
          // Required: the predicate below reaches into `data` by storage key.
          storageKey: types.storageKey,
        })
        .from(types)
        .where(
          and(
            eq(types.workspaceId, workspaceId),
            eq(types.appId, appId),
            inArray(types.kind, [...RELATION_KINDS]),
            sql`config->>'targetTypeId' = ${entry.typeId}`,
          ),
        );

      const groups = [];
      for (const field of relationFields) {
        if (!field.parentId) continue;
        const matches = await db
          .select()
          .from(entries)
          .where(
            and(
              eq(entries.workspaceId, workspaceId),
              eq(entries.typeId, field.parentId),
              field.kind === "multiselect"
                ? sql`data->${storageKeyOf(field)} @> ${JSON.stringify([entryId])}::jsonb`
                : sql`data->>${storageKeyOf(field)} = ${entryId}`,
            ),
          )
          .limit(50);
        if (matches.length === 0) continue;
        const sourceFields = await fieldsOfType(db, workspaceId, field.parentId);
        const sourceConfig = await typeConfigOf(db, workspaceId, field.parentId);
        const [sourceTable] = await db
          .select({ name: types.name })
          .from(types)
          .where(eq(types.id, field.parentId))
          .limit(1);
        groups.push({
          fieldId: field.id,
          fieldName: field.name,
          tableId: field.parentId,
          tableName: sourceTable?.name ?? "?",
          entries: matches.map((match) => ({
            id: match.id,
            label: displayValueOf(
              sourceFields,
              fromStorage(sourceFields, match.data),
              registry,
              match.id,
              sourceConfig,
            ),
          })),
        });
      }
      return groups;
    },
  );

  /** Re-evaluate computed fields on every entry of a type (legacy forceRecalculateAllDataOfType). */
  app.post(
    "/workspaces/:workspaceId/applications/:appId/types/:typeId/recalculate",
    async (request) => {
      const { workspaceId, appId, typeId } = request.params as {
        workspaceId: string;
        appId: string;
        typeId: string;
      };
      const connection = await dataDbForWorkspace(workspaceId);
      const { db } = connection;
      const fields = await fieldsOfType(db, workspaceId, typeId);
      const rows = await db
        .select()
        .from(entries)
        .where(
          and(
            eq(entries.workspaceId, workspaceId),
            eq(entries.appId, appId),
            eq(entries.typeId, typeId),
          ),
        )
        .limit(1000);
      let updated = 0;
      for (const row of rows) {
        const currentData = fromStorage(fields, row.data);
        const computeContext = needsComputeContext(fields)
          ? await resolveComputeContext(db, workspaceId, fields, currentData, row.parentId, {
              entryId: row.id,
              typeId,
              appId,
            })
          : undefined;
        const recomputed = prepareEntryData(fields, currentData, registry, {
          isCreate: false,
          computeContext,
          // The one explicit-recalculation path: manual-mode fields compute
          // here and only here. Init-mode fields still don't — an explicit
          // recalculation must not destroy their hand corrections.
          phase: "recalculate",
        });
        if (JSON.stringify(recomputed) === JSON.stringify(currentData)) continue;
        await db
          .update(entries)
          .set({ data: toStorage(fields, recomputed), updatedAt: new Date() })
          .where(and(eq(entries.workspaceId, workspaceId), eq(entries.id, row.id)));
        updated++;
      }
      // Explicit recalculation also force-refreshes enrichment fields — the
      // one way to re-fetch external data whose input has NOT changed.
      if (fields.some((field) => field.kind === "enrichment")) {
        for (const row of rows) {
          scheduleEnrichment(
            connection,
            { workspaceId, appId, typeId, entryId: row.id },
            { force: true },
          );
        }
      }
      if (updated > 0)
        bus.publish({ scope: "entries", action: "updated", workspaceId, appId, typeId });
      logAction({
        userId: currentUserId(request),
        workspaceId,
        kind: "type.recalculated",
        detail: { appId, typeId, scanned: rows.length, updated },
      });
      return { scanned: rows.length, updated };
    },
  );

  app.post(
    "/workspaces/:workspaceId/applications/:appId/entries",
    {
      schema: {
        summary: "Create a record",
        description:
          "Values are keyed by field id and validated by each field kind's plugin. " +
          "Formulas, defaults and unique constraints are applied server-side.",
        zodBody: createEntrySchema,
      },
    },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const body = createEntrySchema.parse(request.body);
      const connection = await dataDbForWorkspace(workspaceId);
      const { db } = connection;

      // Nesting rules: entries of a nested table require a parent entry of
      // the enclosing table; root-table entries must not carry one.
      const [typeNode] = await db
        .select({ parentId: types.parentId, config: types.config, storageKey: types.storageKey })
        .from(types)
        .where(and(eq(types.workspaceId, workspaceId), eq(types.id, body.typeId)))
        .limit(1);
      if (!typeNode) return reply.code(404).send({ error: "type not found" });
      if (typeAccessDenied(typeNode.config, currentRole(request), "write"))
        return reply
          .code(403)
          .send({ error: "you don't have permission to add to this data type" });
      if (typeNode.parentId === null && body.parentId)
        return reply.code(400).send({ error: "root-table entries cannot have a parent" });
      if (typeNode.parentId !== null) {
        if (!body.parentId)
          return reply.code(400).send({ error: "entries of a nested table require parentId" });
        const [parent] = await db
          .select({ typeId: entries.typeId })
          .from(entries)
          .where(and(eq(entries.workspaceId, workspaceId), eq(entries.id, body.parentId)))
          .limit(1);
        if (!parent) return reply.code(404).send({ error: "parent entry not found" });
        if (parent.typeId !== typeNode.parentId)
          return reply.code(400).send({ error: "parent entry belongs to the wrong table" });
      }

      const quotaError = await entryQuotaError(db, workspaceId, 1);
      if (quotaError) return reply.code(403).send({ error: quotaError });

      const fields = await fieldsOfType(db, workspaceId, body.typeId);
      const aclErrors = lockedFieldErrors(fields, {}, body.data, currentRole(request));
      if (aclErrors.length > 0) return reply.code(403).send({ errors: aclErrors });
      const computeContext = needsComputeContext(fields)
        ? await resolveComputeContext(db, workspaceId, fields, body.data, body.parentId ?? null)
        : undefined;
      const data = prepareEntryData(fields, body.data, registry, {
        isCreate: true,
        computeContext,
      });
      const errors = validateEntryData(fields, data, registry);
      if (errors.length > 0) return reply.code(422).send({ errors });

      let i18n: Record<string, Record<string, unknown>> = {};
      if (body.i18n) {
        const merged = await mergedI18nOrErrors(
          db,
          workspaceId,
          appId,
          fields,
          {},
          body.i18n,
          currentRole(request),
        );
        if ("errors" in merged) return reply.code(422).send({ errors: merged.errors });
        i18n = merged.i18n;
      }

      // Atomic unique check + insert: the advisory lock inside the transaction
      // serialises concurrent creates of the same value (plain check-then-insert
      // would let both pass).
      const created = await db.transaction(async (tx) => {
        const uniqueErrors = await enforceUniqueInTx(tx, workspaceId, body.typeId, fields, data);
        if (uniqueErrors.length > 0) return { uniqueErrors };
        const [row] = await tx
          .insert(entries)
          .values({
            workspaceId,
            appId,
            typeId: body.typeId,
            parentId: body.parentId ?? null,
            data: toStorage(fields, data),
            i18n: i18nToStorage(fields, i18n),
            createdBy: currentUserId(request),
          })
          .returning();
        if (!row) throw new Error("insert returned no row");
        return {
          entry: {
            ...row,
            data: fromStorage(fields, row.data),
            i18n: i18nFromStorage(fields, row.i18n),
          },
        };
      });
      if ("uniqueErrors" in created) return reply.code(422).send({ errors: created.uniqueErrors });
      const entry = created.entry;

      bus.publish({
        scope: "entries",
        action: "created",
        workspaceId,
        appId,
        typeId: body.typeId,
        id: entry.id,
      });
      triggerWorkflows(
        "entryCreated",
        { workspaceId, appId, typeId: body.typeId, entryId: entry.id, data, depth: 0 },
        connection,
      );
      scheduleRecompute(connection, registry, {
        workspaceId,
        appId,
        typeId: body.typeId,
        entryId: entry.id,
      });
      scheduleEnrichment(connection, {
        workspaceId,
        appId,
        typeId: body.typeId,
        entryId: entry.id,
      });
      recordEntryHistory(db, {
        workspaceId,
        entryId: entry.id,
        typeId: body.typeId,
        action: "created",
        data: toStorage(fields, data),
        changedBy: currentUserId(request),
      });
      logAction({
        userId: currentUserId(request),
        workspaceId,
        kind: "entry.created",
        detail: { appId, typeId: body.typeId, entryId: entry.id },
      });
      return reply.code(201).send(entry);
    },
  );

  app.patch(
    "/workspaces/:workspaceId/applications/:appId/entries/:entryId",
    {
      schema: {
        summary: "Update a record",
        description: "Partial update: only the field ids present in `data` are changed.",
        zodBody: updateEntrySchema,
      },
    },
    async (request, reply) => {
      const { workspaceId, appId, entryId } = request.params as {
        workspaceId: string;
        appId: string;
        entryId: string;
      };
      const body = updateEntrySchema.parse(request.body);
      const connection = await dataDbForWorkspace(workspaceId);
      const { db } = connection;

      const [existing] = await db
        .select()
        .from(entries)
        .where(and(eq(entries.workspaceId, workspaceId), eq(entries.id, entryId)))
        .limit(1);
      if (!existing) return reply.code(404).send({ error: "entry not found" });
      const editConfig = await typeConfigOf(db, workspaceId, existing.typeId);
      if (typeAccessDenied(editConfig, currentRole(request), "write"))
        return reply.code(403).send({ error: "you don't have permission to edit this data type" });
      if (
        ownRowsOnly(editConfig, currentRole(request), "write") &&
        existing.createdBy !== currentUserId(request)
      )
        return reply.code(403).send({ error: "you can only edit records you created" });

      const fields = await fieldsOfType(db, workspaceId, existing.typeId);
      const aclErrors = lockedFieldErrors(
        fields,
        fromStorage(fields, existing.data),
        body.data,
        currentRole(request),
      );
      if (aclErrors.length > 0) return reply.code(403).send({ errors: aclErrors });
      const roErrors = readOnlyFieldErrors(fields, fromStorage(fields, existing.data), body.data);
      if (roErrors.length > 0) return reply.code(403).send({ errors: roErrors });
      const mergedInput = { ...fromStorage(fields, existing.data), ...body.data };
      const computeContext = needsComputeContext(fields)
        ? await resolveComputeContext(db, workspaceId, fields, mergedInput, existing.parentId, {
            entryId,
            typeId: existing.typeId,
            appId,
          })
        : undefined;
      const merged = prepareEntryData(fields, mergedInput, registry, {
        isCreate: false,
        computeContext,
      });
      const errors = validateEntryData(fields, merged, registry);
      if (errors.length > 0) return reply.code(422).send({ errors });

      let nextI18n = i18nFromStorage(fields, existing.i18n);
      if (body.i18n) {
        const mergedI18n = await mergedI18nOrErrors(
          db,
          workspaceId,
          appId,
          fields,
          nextI18n ?? {},
          body.i18n,
          currentRole(request),
        );
        if ("errors" in mergedI18n) return reply.code(422).send({ errors: mergedI18n.errors });
        nextI18n = mergedI18n.i18n;
      }

      // Atomic unique check + update (advisory lock serialises concurrent
      // writers of the same value); the row itself is excluded from the check.
      const result = await db.transaction(async (tx) => {
        const uniqueErrors = await enforceUniqueInTx(
          tx,
          workspaceId,
          existing.typeId,
          fields,
          merged,
          entryId,
        );
        if (uniqueErrors.length > 0) return { uniqueErrors };
        const [row] = await tx
          .update(entries)
          .set({
            data: toStorage(fields, merged),
            i18n: i18nToStorage(fields, nextI18n ?? {}),
            updatedBy: currentUserId(request),
            updatedAt: new Date(),
          })
          .where(and(eq(entries.workspaceId, workspaceId), eq(entries.id, entryId)))
          .returning();
        if (!row) throw new Error("update returned no row");
        return {
          updated: {
            ...row,
            data: fromStorage(fields, row.data),
            i18n: i18nFromStorage(fields, row.i18n),
          },
        };
      });
      if ("uniqueErrors" in result) return reply.code(422).send({ errors: result.uniqueErrors });
      const updated = result.updated;

      bus.publish({
        scope: "entries",
        action: "updated",
        workspaceId,
        appId,
        typeId: existing.typeId,
        id: entryId,
      });
      triggerWorkflows(
        "entryUpdated",
        { workspaceId, appId, typeId: existing.typeId, entryId, data: merged, depth: 0 },
        connection,
      );
      scheduleRecompute(connection, registry, {
        workspaceId,
        appId,
        typeId: existing.typeId,
        entryId,
      });
      scheduleEnrichment(connection, { workspaceId, appId, typeId: existing.typeId, entryId });
      recordEntryHistory(db, {
        workspaceId,
        entryId,
        typeId: existing.typeId,
        action: "updated",
        data: existing.data, // snapshot BEFORE the change
        changedBy: currentUserId(request),
      });
      return updated;
    },
  );

  app.delete(
    "/workspaces/:workspaceId/applications/:appId/entries/:entryId",
    async (request, reply) => {
      const { workspaceId, appId, entryId } = request.params as {
        workspaceId: string;
        appId: string;
        entryId: string;
      };
      const { db } = await dataDbForWorkspace(workspaceId);
      const [target] = await db
        .select({ typeId: entries.typeId, createdBy: entries.createdBy })
        .from(entries)
        .where(and(eq(entries.workspaceId, workspaceId), eq(entries.id, entryId)))
        .limit(1);
      if (!target) return reply.code(404).send({ error: "entry not found" });
      const deleteConfig = await typeConfigOf(db, workspaceId, target.typeId);
      if (typeAccessDenied(deleteConfig, currentRole(request), "write"))
        return reply
          .code(403)
          .send({ error: "you don't have permission to delete from this data type" });
      if (
        ownRowsOnly(deleteConfig, currentRole(request), "write") &&
        target.createdBy !== currentUserId(request)
      )
        return reply.code(403).send({ error: "you can only delete records you created" });
      // Cascade: nested child records go with their parent (BFS, capped).
      const toDelete = [entryId];
      const descendants: { id: string; typeId: string; createdBy: string | null }[] = [];
      let frontier = [entryId];
      while (frontier.length > 0 && toDelete.length < 5000) {
        const children = await db
          .select({ id: entries.id, typeId: entries.typeId, createdBy: entries.createdBy })
          .from(entries)
          .where(and(eq(entries.workspaceId, workspaceId), inArray(entries.parentId, frontier)));
        frontier = children.map((child) => child.id);
        descendants.push(...children);
        toDelete.push(...frontier);
      }
      // Row-level security applies to the cascade too: a member must not delete
      // child records created by someone else. Check each descendant against its
      // own type's rowLevel config (cached), and refuse the whole delete rather
      // than partially delete, if any is owned by another user.
      if (!roleAtLeast(currentRole(request), "admin")) {
        const configCache = new Map<string, unknown>();
        for (const child of descendants) {
          let config = configCache.get(child.typeId);
          if (config === undefined) {
            config = await typeConfigOf(db, workspaceId, child.typeId);
            configCache.set(child.typeId, config);
          }
          if (
            ownRowsOnly(config, currentRole(request), "write") &&
            child.createdBy !== currentUserId(request)
          ) {
            return reply
              .code(403)
              .send({ error: "this record has child records created by another user" });
          }
        }
      }
      const deleted = await db
        .delete(entries)
        .where(and(eq(entries.workspaceId, workspaceId), inArray(entries.id, toDelete)))
        .returning({ id: entries.id, typeId: entries.typeId, data: entries.data });
      if (deleted.length === 0) return reply.code(404).send({ error: "entry not found" });
      for (const gone of deleted) {
        recordEntryHistory(db, {
          workspaceId,
          entryId: gone.id,
          typeId: gone.typeId,
          action: "deleted",
          data: gone.data,
          changedBy: currentUserId(request),
        });
      }
      logAction({
        userId: currentUserId(request),
        workspaceId,
        kind: "entry.deleted",
        detail: { appId, entryId, cascaded: deleted.length - 1 },
      });

      bus.publish({
        scope: "entries",
        action: "deleted",
        workspaceId,
        appId,
        typeId: deleted[0]?.typeId,
        id: entryId,
      });
      return reply.code(204).send();
    },
  );
}
