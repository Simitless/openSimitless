import {
  backlinkGroupSchema,
  controlSchema,
  createEntrySchema,
  dataSchema,
  entriesListResponseSchema,
  entryDetailSchema,
  entryHistoryItemSchema,
  entryLookupItemSchema,
  entrySchema,
  filterSchema,
  filterTreeSchema,
  issueReportSchema,
  OBJECT_KIND,
  PAGE_KIND,
  recalculateResultSchema,
  roleAtLeast,
  updateEntrySchema,
} from "@simitless/core";
import { and, desc, eq, getTableColumns, inArray, or, type SQL, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireAppAccess } from "../auth/appAccess";
import {
  currentRole,
  currentUserId,
  requireDataCapability,
  requireUser,
  requireWorkspaceMember,
} from "../auth/session";
import { controlDb } from "../db/control";
import { dataDbForWorkspace } from "../db/routing";
import { logAction, recordEntryHistory } from "../modules/audit";
import {
  automationAuthors,
  connectorAuthors,
  historyAuthor,
  isPersonAuthor,
} from "../modules/historyAuthor";
import {
  hiddenFieldIds,
  lockedFieldErrors,
  ownRowsOnly,
  readOnlyFieldErrors,
  scrubEntryData,
  typeAccessDenied,
} from "../modules/entries/acl";
import { needsComputeContext, resolveComputeContext } from "../modules/entries/computeContext";
import {
  addChildRefusal,
  removeChildrenRefusal,
  writeRulesOf,
} from "../modules/entries/constraints";
import {
  groupBySchema,
  groupExprFor,
  MAX_GROUPS,
  measureExprFor,
  measureKey,
  measuresSchema,
  resolveGroupRefs,
} from "../modules/entries/aggregate";
import { aggregateRuleErrors, deleteAggregateErrors } from "../modules/entries/childAggregates";
import { periodDeleteRefusal, periodLockErrors } from "../modules/entries/periodLock";
import {
  collectRefIds,
  displayValueOf,
  fullPathTypeIds,
  RELATION_KINDS,
} from "../modules/entries/display";
import { scheduleEnrichment } from "../modules/entries/enrich";
import { entryTableFor } from "../modules/entries/entryTable";
import { scheduleFieldIndexes } from "../modules/entries/fieldIndexes";
import { filterFieldIds, translateFilters, translateFilterTree } from "../modules/entries/filters";
import { contentLangsOf, mergeI18nPatch } from "../modules/entries/i18n";
import { scanIssues } from "../modules/entries/issues";
import {
  cursorPlan,
  decodeCursor,
  encodeCursor,
  orderByFor,
  type SortKey,
} from "../modules/entries/keyset";
import { prepareEntryData } from "../modules/entries/prepare";
import { entryReadAccess } from "../modules/entries/read";
import { readableEntry } from "../modules/entries/recordAccess";
import { type RecomputeEvent, scheduleRecompute } from "../modules/entries/recompute";
import {
  atVersion,
  CHANGED_MEANWHILE,
  redoWhileChanged,
  rowVersion,
  WRITE_ATTEMPTS,
} from "../modules/entries/versionedWrite";
import { applySequences } from "../modules/entries/sequence";
import {
  fromStorage,
  i18nFromStorage,
  i18nToStorage,
  storageKeyOf,
  toStorage,
} from "../modules/entries/storageEncoding";
import { prefixTsquery } from "../modules/entries/tsquery";
import { childTableTypeIdsOf, loadReferencedEntries } from "../modules/entries/typeScope";
import { enforceUniqueInTx, uniqueConstraintErrors } from "../modules/entries/unique";
import { type FieldError, type FieldRow, validateEntryData } from "../modules/entries/validate";
import { isNumericField, keyLiteral, sortExpr } from "../modules/entries/valueExpr";
import { type StoredRow, toWire } from "../modules/entries/wire";
import { forgetComments } from "../modules/comments";
import { forgetEntryLinks, indexLinks, referencesInData } from "../modules/entryLinks";
import { markOrphans } from "../modules/orphanObjects";
import { entryQuotaError } from "../modules/quota";
import { resolveRequestZone, resolveScopeZone } from "../modules/requestZone";
import { leafToSql } from "../modules/entries/filterOps";
import { daySearchFilters, searchedDay } from "../modules/entries/searchDay";
import { fileUrlsIn } from "../modules/storageKeys";
import { triggerWorkflows } from "../modules/workflows/engine";

const filterListSchema = z.array(filterSchema);

/**
 * B32 drag-to-reorder: the ids of one page, in their new order. Bounded
 * because this renumbers the ids it is given — a caller wanting to reorder
 * more than a screenful is describing a sort, not a drag.
 */
const reorderSchema = z.object({
  fieldId: z.string().min(1),
  orderedIds: z.array(z.string().min(1)).min(1).max(500),
});

import { appLockGuard } from "../modules/appLock";
import { boundedCount } from "../modules/entries/boundedCount";
import { registry } from "../plugins";
import { bus } from "../realtime";

const { types } = dataSchema;

type DataDb = Awaited<ReturnType<typeof dataDbForWorkspace>>["db"];

/**
 * The record's table, for the routes whose path carries only an entry id.
 *
 * DESIGN-STORAGE.md §10 Q3: with a table per type, an id alone does not say
 * where to look, and the decision was to **require the type** rather than keep
 * a directory table — measured at 0.04 ms and one round trip against
 * `entry_index`'s 0.28 ms, two round trips and a second write per insert. Every
 * caller has it: the client is looking at a table when it opens, edits or
 * deletes a record.
 */
function requiredTypeId(request: { query: unknown }): string | null {
  const { typeId } = (request.query ?? {}) as { typeId?: string };
  return typeof typeId === "string" && typeId !== "" ? typeId : null;
}

/**
 * The ids of this app's tables, as a subquery — for the routes that reach a
 * record through `entries_history`, which is one table per workspace and so
 * carries no app boundary of its own. The type id stored on a history row is
 * the only link back to an app.
 */
function tablesOfApp(db: DataDb, workspaceId: string, appId: string) {
  return db
    .select({ id: types.id })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.appId, appId)));
}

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

/**
 * Labels for the records a page references, grouped by the table they live in.
 *
 * The grouping comes from the relation fields themselves (`config.targetTypeId`)
 * rather than from the rows, which is what makes this one query per referenced
 * table instead of a fan-out — and what guarantees each row is decoded with its
 * own type's fields.
 */
async function labelEntries(
  db: DataDb,
  workspaceId: string,
  idsByType: Map<string, string[]>,
  role: string,
  userId: string,
  /** Target types whose labels the referring field wants parent-qualified (B30). */
  fullPathTypes?: Set<string>,
): Promise<Record<string, string>> {
  if (idsByType.size === 0) return {};
  const rows = await loadReferencedEntries(db, workspaceId, idsByType);
  const fieldsByType = new Map<string, FieldRow[]>();
  const configByType = new Map<string, unknown>();
  const labels: Record<string, string> = {};
  const labelRows = async (batch: typeof rows) => {
    for (const row of batch) {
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
        await resolveScopeZone(workspaceId),
        config as Record<string, unknown>,
      );
    }
  };
  await labelRows(rows);

  // B30 full-path labels (legacy showfullLink): rows of a sub-table the
  // referring field marked `fullPath` get their parent record's label in
  // front — "Order 1042 | Line 3". One hop, through the enclosing table
  // (`types.parentId`), with the parents' labels computed by the same
  // ACL-checked path as everything else.
  if (fullPathTypes && fullPathTypes.size > 0) {
    const parentIdsByType = new Map<string, string[]>();
    const enclosingOf = new Map<string, string>();
    for (const [typeId] of idsByType) {
      if (!fullPathTypes.has(typeId)) continue;
      const [node] = await db
        .select({ parentId: types.parentId })
        .from(types)
        .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
        .limit(1);
      if (node?.parentId) enclosingOf.set(typeId, node.parentId);
    }
    for (const row of rows) {
      const enclosing = enclosingOf.get(row.typeId);
      if (!enclosing || !row.parentId) continue;
      const group = parentIdsByType.get(enclosing) ?? [];
      if (!group.includes(row.parentId)) group.push(row.parentId);
      parentIdsByType.set(enclosing, group);
    }
    if (parentIdsByType.size > 0) {
      const parentRows = await loadReferencedEntries(db, workspaceId, parentIdsByType);
      await labelRows(parentRows);
      const parentLabels = new Map(parentRows.map((parent) => [parent.id, labels[parent.id]]));
      for (const row of rows) {
        if (!enclosingOf.has(row.typeId) || !row.parentId) continue;
        const own = labels[row.id];
        const parent = parentLabels.get(row.parentId);
        if (own !== undefined && parent !== undefined) labels[row.id] = `${parent} | ${own}`;
      }
    }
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

  app.get(
    "/workspaces/:workspaceId/applications/:appId/entries",
    {
      schema: {
        summary: "List a table's records",
        description:
          "Three response shapes depending on query params: `idsOnly=1` returns just " +
          "matching ids; `resolve=refs` wraps the entries with resolved relation/user " +
          "display labels and pagination metadata; otherwise a bare array (the cursor, " +
          "when there is a next page, rides in the `x-next-cursor` header instead).",
        zodResponse: { 200: entriesListResponseSchema },
      },
    },
    async (request, reply) => {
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
         * `offset`. Pages taken this way cannot repeat or skip rows when writes
         * land mid-walk — but they are NOT cheaper than an offset today; see the
         * correction in `keyset.ts`.
         */
        cursor?: string;
        parentId?: string;
        resolve?: string;
        /** B18 P2 select-all-matching: return only {ids, total} of every match. */
        idsOnly?: string;
        /**
         * Restrict to these record ids (comma-separated). M62 P2's "show me the
         * records with this issue": validity is a plugin predicate and cannot be
         * a filter (see `modules/entries/issues.ts`), so the issue report answers
         * with ids and the table asks for them here — through the ordinary list
         * pipeline, which is what keeps the ACL, the paging and the cells right.
         */
        ids?: string;
      };
      if (!query.typeId) return reply.code(400).send({ error: "typeId query param is required" });
      const listTypeId = query.typeId;
      const limit = Math.min(Number(query.limit) || 50, 200);

      const connection = await dataDbForWorkspace(workspaceId);
      const { db } = connection;
      const typeConfig = await typeConfigOf(db, workspaceId, query.typeId);
      if (typeAccessDenied(typeConfig, currentRole(request), "read"))
        return reply.code(403).send({ error: "you don't have access to this data type" });
      const fields = await fieldsOfType(db, workspaceId, query.typeId);
      // The type's own table. `type_id` is gone as a predicate because it is gone
      // as a column — the table IS the type.
      const table = entryTableFor(query.typeId);
      const conditions = [eq(table.workspaceId, workspaceId), eq(table.appId, appId)];
      // Field ids this request filtered or sorted on. §10 Q1 decided indexes are
      // created "on first filter/sort" — asking for one IS the demand signal, so
      // the request that would have benefited pays nothing and the next one does.
      const wanted = new Set<string>();
      // Owner-based row permissions: members see only their own records.
      if (ownRowsOnly(typeConfig, currentRole(request), "read")) {
        conditions.push(eq(table.createdBy, currentUserId(request)));
      }
      if (query.parentId) {
        conditions.push(eq(table.parentId, query.parentId));
      }
      if (query.ids !== undefined) {
        const ids = query.ids.split(",").filter(Boolean);
        // An explicit but empty list means "these zero records", not "no filter" —
        // otherwise clearing a selection would silently show everything.
        conditions.push(ids.length > 0 ? inArray(table.id, ids) : sql`false`);
      }
      if (query.q) {
        const role = currentRole(request);
        const dataFields = fields.filter((f) => f.kind !== OBJECT_KIND);
        // Effective ACL: the tsvector indexes every field's text, so a
        // calculation echoing a hidden column would make that column
        // searchable — a match is an answer about a value.
        const searchHidden = hiddenFieldIds(fields, role);
        const readable = dataFields.filter((f) => !searchHidden.has(f.id));
        let textMatch: SQL;
        if (readable.length === dataFields.length) {
          // No hidden fields for this role: use the indexed generated tsvector.
          textMatch = sql`search @@ websearch_to_tsquery('simple', ${query.q})`;
        } else if (readable.length === 0) {
          // Every field is hidden from this role: search can match nothing.
          textMatch = sql`false`;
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
          //
          // Each readable field contributes its translations too (M58 P2 put
          // them in the generated vector, and the degraded path must match
          // the same text or a role with one hidden column would lose
          // translated search everywhere). `$.*."key"` reads that key across
          // every language; bound as a parameter, so the key never touches
          // the jsonpath literal.
          const parts = readable.flatMap((f) => [
            sql`coalesce(data->>${keyLiteral(storageKeyOf(f))}, '')`,
            sql`coalesce(jsonb_path_query_array(i18n, ${`$.*."${storageKeyOf(f)}"`}::jsonpath)::text, '')`,
          ]);
          const doc = sql.join(parts, sql`, `);
          textMatch = sql`to_tsvector('simple', concat_ws(' ', ${doc})) @@ websearch_to_tsquery('simple', ${query.q})`;
        }
        // #402: a search that is a day also finds what *shows* that day, in
        // the asker's zone, through the filter planner's own day rule. Over
        // readable fields only, like the text match above.
        const day = searchedDay(query.q);
        const dayFilters = day ? daySearchFilters(readable, day) : [];
        const byDay: SQL[] = [];
        if (dayFilters.length > 0) {
          const zone = await resolveRequestZone(request, workspaceId);
          const fieldsById = new Map(fields.map((field) => [field.id, field]));
          for (const filter of dayFilters) {
            const { condition } = leafToSql(filter, fieldsById, registry, zone);
            if (condition) byDay.push(condition);
          }
        }
        conditions.push(byDay.length > 0 ? (or(textMatch, ...byDay) ?? textMatch) : textMatch);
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
        for (const fieldId of filterFieldIds(tree)) wanted.add(fieldId);
        // B35 P2: a day named against an instant column is a range, and which
        // range depends on where the asker is.
        const zone = await resolveRequestZone(request, workspaceId);
        const { condition, errors } = translateFilterTree(fields, tree, registry, zone);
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
        for (const fieldId of filterFieldIds(parsed)) wanted.add(fieldId);
        const zone = await resolveRequestZone(request, workspaceId);
        const { conditions: filterConditions, errors } = translateFilters(
          fields,
          parsed,
          registry,
          zone,
        );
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
          // Taken from the shared definition rather than spelled out here. Three
          // things must agree byte for byte: this ORDER BY, the cursor's keyset
          // predicate (which compares the same expression), and the expression
          // index built to serve them. Any two of them disagreeing does not
          // error — the sort just stops using the index, silently.
          const numeric = isNumericField(field);
          keys.push({
            expr: sortExpr(field),
            dir: key.dir === -1 ? -1 : 1,
            type: numeric ? "numeric" : "text",
            // A field's value is absent on plenty of rows, so this one really is
            // nullable: it keeps NULLS LAST and its null branches.
            nullable: true,
          });
          // Asking to sort on a field IS the demand signal for an index (§10 Q1:
          // "indexed on first filter/sort"). Scheduled, never awaited.
          wanted.add(field.id);
        }
      }
      // Recency tiebreaker, then the id — unique and never null, so a page
      // boundary landing between equal rows can neither repeat nor skip them.
      // The cursor depends on that last key being unique.
      //
      // `nullable: false` is load-bearing rather than tidy: both are NOT NULL
      // columns, and saying so is what lets `ORDER BY updated_at DESC` match the
      // table's `(workspace_id, app_id, updated_at DESC)` index. Asking for
      // `DESC NULLS LAST` — which is what this did — describes a different
      // ordering, so that index was never used for an unsorted list.
      keys.push({ expr: sql`${table.updatedAt}`, dir: -1, type: "timestamptz", nullable: false });
      keys.push({ expr: sql`${table.id}`, dir: -1, type: "text", nullable: false });
      const orderBys: SQL[] = orderByFor(keys);

      // Demand met, off the request path. Scheduled here rather than after the
      // query so it covers every way out of this route — the id-only branch, the
      // bare array and the enriched shape alike — and because nothing below waits
      // on it either way. `scheduleFieldIndexes` no-ops for a field it has
      // already built in this process.
      for (const fieldId of wanted) {
        const field = fields.find((candidate) => candidate.id === fieldId);
        if (field && field.kind !== OBJECT_KIND) {
          scheduleFieldIndexes(connection, field, query.typeId);
        }
      }

      // Cursor paging, when asked for. `offset` still works and is unchanged —
      // the page-numbered UI depends on being able to jump, which a cursor cannot
      // do. A cursor is for walking: exports, syncs, "load more", and any client
      // reading a large table in order.
      //
      // A nullable sort key splits the ordering into a block of rows that have a
      // value and a tail of rows that do not, and those are paged separately —
      // see `cursorPlan`. Everything up to here is the scope and the filters,
      // which the tail query needs too, so it is captured before the cursor
      // narrows it.
      const scoped = [...conditions];
      let plan: ReturnType<typeof cursorPlan>;
      if (query.cursor) {
        const position = decodeCursor(query.cursor, keys.length);
        // A cursor taken under one sort and replayed under another would return a
        // plausible but wrong slice. Refuse rather than answer.
        if (!position) return reply.code(400).send({ error: "cursor is not valid for this query" });
        plan = cursorPlan(keys, position);
        // The id list and the count take the single inclusive predicate: they do
        // not paginate, so a two-query split would change what they answer.
        if (plan) conditions.push(plan.inclusive);
      }
      const offset = query.cursor ? 0 : Math.max(Number(query.offset) || 0, 0);

      // B18 P2: ids of every matching row (same access rules, filters, order) —
      // lets "select all N matching" feed the id-based bulk actions without
      // shipping row data. Own cap, far above the page-size cap.
      if (query.idsOnly === "1") {
        const cap = Math.min(Number(query.limit) || 2000, 5000);
        const [idRows, counted] = await Promise.all([
          db
            .select({ id: table.id })
            .from(table)
            .where(and(...conditions))
            .orderBy(...orderBys)
            .limit(cap),
          boundedCount(db, query.typeId, conditions),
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
      const page = (where: SQL | undefined, take: number, skip = 0) =>
        db
          .select({ ...getTableColumns(table), ...keyColumns })
          .from(table)
          .where(where)
          .orderBy(...orderBys)
          .limit(take)
          .offset(skip);

      // One query, unless the walk has just run out of rows that have a value for
      // the sort field — then the rest of the page comes from the null tail,
      // which no comparison can reach. `plan.primary` seeks; so does the tail.
      const selected = plan
        ? await (async () => {
            const primary = await page(and(...scoped, plan.primary), limit);
            if (!plan.tail || primary.length >= limit) return primary;
            const tail = await page(and(...scoped, plan.tail), limit - primary.length);
            return [...primary, ...tail];
          })()
        : await page(and(...conditions), limit, offset);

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
        return toWire(rest as StoredRow, {
          fields,
          registry,
          typeId: listTypeId,
          role,
          withI18n: true,
        });
      });

      // The bare-array shape predates cursors and is what most callers still
      // read, so it stays exactly as it was; the cursor rides in a header for
      // clients that want it without changing the body's shape.
      if (query.resolve !== "refs") {
        if (nextCursor) reply.header("x-next-cursor", nextCursor);
        return rows;
      }

      // Enriched shape: resolve relation/user references to display labels.
      const { entryIdsByType, userIds } = collectRefIds(
        fields,
        rows as { data: Record<string, unknown> }[],
      );
      // Record count for the paginator (respects the same filters/search), but
      // bounded — see boundedCount.
      const [refs, users, counted] = await Promise.all([
        labelEntries(
          db,
          workspaceId,
          entryIdsByType,
          role,
          currentUserId(request),
          fullPathTypeIds(fields),
        ),
        labelUsers(userIds),
        boundedCount(db, query.typeId, conditions),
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
    },
  );

  /**
   * Server-side aggregation: grouped measures the size of the GROUPS, never
   * the rows — the query a trial balance or a pivot view asks. The rollup
   * formulas answer the per-record reading of the same question; this is the
   * whole-table one, and it must stay a query (aggregate.ts says why).
   */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/entries/aggregate",
    {
      schema: {
        summary: "Grouped aggregation over a table",
        description:
          "GROUP BY up to 3 fields (dates take a day/month/year bucket, read in the requester's zone) " +
          "with count plus up to 8 numeric measures (sum/avg/min/max). Sums travel as decimal strings. " +
          "Filters and access rules apply exactly as on the list route.",
      },
    },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const query = request.query as {
        typeId?: string;
        groupBy?: string;
        measures?: string;
        filters?: string;
        filterTree?: string;
        match?: string;
        parentId?: string;
      };
      if (!query.typeId) return reply.code(400).send({ error: "typeId query param is required" });

      let groupBy: z.infer<typeof groupBySchema>;
      let measures: z.infer<typeof measuresSchema>;
      try {
        groupBy = groupBySchema.parse(JSON.parse(query.groupBy ?? "[]"));
      } catch {
        return reply
          .code(400)
          .send({ error: "groupBy must be a JSON array of 1-3 {fieldId, bucket?}" });
      }
      try {
        measures = measuresSchema.parse(JSON.parse(query.measures ?? "[]"));
      } catch {
        return reply.code(400).send({ error: "measures must be a JSON array of {fieldId, fn}" });
      }

      const connection = await dataDbForWorkspace(workspaceId);
      const { db } = connection;
      const typeConfig = await typeConfigOf(db, workspaceId, query.typeId);
      if (typeAccessDenied(typeConfig, currentRole(request), "read"))
        return reply.code(403).send({ error: "you don't have access to this data type" });
      const fields = await fieldsOfType(db, workspaceId, query.typeId);
      const fieldsById = new Map(fields.map((field) => [field.id, field]));
      const role = currentRole(request);

      // Every field this request reads — grouped, measured or filtered — must
      // be readable by this role. An aggregate leaks a hidden column as surely
      // as a list does (M62's lesson, applied before it is re-learnt).
      //
      // The *effective* ACL, not the field's own: a calculation is a view of
      // the fields it reads, so `max()` of a formula echoing a hidden column
      // returns that column's largest value. `scrubEntryData` has always
      // followed the inheritance; this guard used not to.
      const hidden = hiddenFieldIds(fields, role);
      const referenced = [
        ...groupBy.map((entry) => entry.fieldId),
        ...measures.map((entry) => entry.fieldId),
      ];
      for (const fieldId of referenced) {
        const field = fieldsById.get(fieldId);
        if (!field) return reply.code(400).send({ error: `unknown field ${fieldId}` });
        if (hidden.has(fieldId))
          return reply.code(403).send({ error: `you don't have access to "${field.name}"` });
      }

      const table = entryTableFor(query.typeId);
      const conditions = [eq(table.workspaceId, workspaceId), eq(table.appId, appId)];
      if (ownRowsOnly(typeConfig, role, "read"))
        conditions.push(eq(table.createdBy, currentUserId(request)));
      if (query.parentId) conditions.push(eq(table.parentId, query.parentId));

      const zone = await resolveRequestZone(request, workspaceId);
      if (query.filterTree) {
        let tree: z.infer<typeof filterTreeSchema>;
        try {
          tree = filterTreeSchema.parse(JSON.parse(query.filterTree));
        } catch {
          return reply
            .code(400)
            .send({ error: "filterTree must be a JSON {match, conditions[]} group" });
        }
        for (const fieldId of filterFieldIds(tree)) {
          const field = fieldsById.get(fieldId);
          if (field && hidden.has(fieldId))
            return reply.code(403).send({ error: `you don't have access to "${field.name}"` });
        }
        const { condition, errors } = translateFilterTree(fields, tree, registry, zone);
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
        for (const fieldId of filterFieldIds(parsed)) {
          const field = fieldsById.get(fieldId);
          if (field && hidden.has(fieldId))
            return reply.code(403).send({ error: `you don't have access to "${field.name}"` });
        }
        const { conditions: filterConditions, errors } = translateFilters(
          fields,
          parsed,
          registry,
          zone,
        );
        if (errors.length > 0) return reply.code(400).send({ error: errors.join("; ") });
        const combined = query.match === "any" ? or(...filterConditions) : and(...filterConditions);
        if (combined) conditions.push(combined);
      }

      // Group keys FIRST in the selection, then grouped by ordinal position
      // (GROUP BY 1, 2). Not a style choice: a bucketed key carries bound
      // parameters (the zone, the format), and repeating the expression in
      // GROUP BY binds a SECOND set — $1 in SELECT, $4 in GROUP BY — which
      // Postgres reads as two different expressions and refuses. An ordinal
      // names the output column, parameters and all.
      const selection: Record<string, SQL> = {};
      for (const [index, entry] of groupBy.entries()) {
        const field = fieldsById.get(entry.fieldId);
        if (!field) continue; // refused above; keeps the compiler honest
        const built = groupExprFor(field, entry.bucket, zone);
        if ("error" in built) return reply.code(400).send({ error: built.error });
        selection[`g${index}`] = sql`${built.expr}`;
      }
      const positions = groupBy.map((_, index) => sql.raw(String(index + 1)));
      selection.count = sql`count(*)::int`;
      for (const [index, measure] of measures.entries()) {
        const field = fieldsById.get(measure.fieldId);
        if (!field) continue;
        const built = measureExprFor(field, measure.fn);
        if ("error" in built) return reply.code(400).send({ error: built.error });
        selection[`m${index}`] = built.expr;
      }

      // One page more than the cap, so "truncated" is an observation and not
      // a guess. Ordered by the group key: a report reads top to bottom.
      const rows = (await db
        .select(selection)
        .from(table)
        .where(and(...conditions))
        .groupBy(...positions)
        .orderBy(...positions)
        .limit(MAX_GROUPS + 1)) as Record<string, unknown>[];

      const truncated = rows.length > MAX_GROUPS;
      const groups = (truncated ? rows.slice(0, MAX_GROUPS) : rows).map((row) => ({
        key: Object.fromEntries(
          groupBy.map((entry, index) => [
            entry.fieldId,
            (row[`g${index}`] as string | null) ?? null,
          ]),
        ),
        count: Number(row.count ?? 0),
        measures: Object.fromEntries(
          measures.map((measure, index) => [
            measureKey(measure),
            (row[`m${index}`] as string | null) ?? null,
          ]),
        ),
      }));
      // Relation group keys are record ids; a report reads labels. Resolved
      // here (with the target's self-relation, when it has exactly one) so
      // the pivot can both name accounts and roll their hierarchy up.
      const refs = await resolveGroupRefs(
        db,
        workspaceId,
        registry,
        fieldsById,
        groupBy,
        groups,
        role,
      );
      return { groups, truncated, refs };
    },
  );

  /** Lightweight lookup for relation pickers: [{id, label}]. */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/entries-lookup",
    {
      schema: {
        summary: "Relation-picker candidates",
        zodResponse: { 200: z.array(entryLookupItemSchema) },
      },
    },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const query = request.query as { typeId?: string; q?: string };
      if (!query.typeId) return reply.code(400).send({ error: "typeId is required" });
      const { db } = await dataDbForWorkspace(workspaceId);
      // The relation picker is a read of the target type — apply its read ACL and
      // row-level security so it can't enumerate labels the role can't see.
      const lookupConfig = await typeConfigOf(db, workspaceId, query.typeId);
      if (typeAccessDenied(lookupConfig, currentRole(request), "read"))
        return reply.code(403).send({ error: "you don't have access to this data type" });
      const table = entryTableFor(query.typeId);
      const conditions = [eq(table.workspaceId, workspaceId), eq(table.appId, appId)];
      if (ownRowsOnly(lookupConfig, currentRole(request), "read"))
        conditions.push(eq(table.createdBy, currentUserId(request)));
      const lookupQuery = query.q ? prefixTsquery(query.q) : null;
      if (lookupQuery) conditions.push(sql`search @@ to_tsquery('simple', ${lookupQuery})`);
      const rows = await db
        .select()
        .from(table)
        .where(and(...conditions))
        .orderBy(desc(table.updatedAt))
        .limit(20);
      const fields = await fieldsOfType(db, workspaceId, query.typeId);
      const role = currentRole(request);
      // A label is text the server writes: on the workspace's clock (B110).
      const labelZone = await resolveScopeZone(workspaceId);
      return rows.map((row) => ({
        id: row.id,
        label: displayValueOf(
          fields,
          scrubEntryData(fields, fromStorage(fields, row.data), role),
          registry,
          row.id,
          labelZone,
          lookupConfig,
        ),
      }));
    },
  );

  /**
   * Which stored values no longer satisfy their field (M62 P2).
   *
   * Bounded on purpose — see `modules/entries/issues.ts` for why validity
   * cannot be a SQL predicate and what the cap costs. Fields are narrowed to
   * what the caller may read before the scan: a maker must not learn that a
   * column they cannot see holds bad data, which is as much a disclosure as
   * the value would be.
   */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/entries/issues",
    {
      schema: {
        summary: "Report values that no longer satisfy their field",
        description:
          'Grouped per field and per rule, so one line reads "37 records have an invalid ' +
          'email". Bounded: past the scan cap every count is a lower bound and `exact` is false.',
        zodResponse: { 200: issueReportSchema },
      },
    },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const { typeId } = request.query as { typeId?: string };
      if (!typeId) return reply.code(400).send({ error: "typeId query param is required" });

      const { db } = await dataDbForWorkspace(workspaceId);
      const typeConfig = await typeConfigOf(db, workspaceId, typeId);
      const role = currentRole(request);
      const fields = await fieldsOfType(db, workspaceId, typeId);
      const access = entryReadAccess(typeId, typeConfig, fields, role, currentUserId(request));
      if (access.denied)
        return reply.code(403).send({ error: "you don't have access to this data type" });

      const table = entryTableFor(typeId);
      // `access.canRead` rather than the field's own ACL: an issue reported
      // against a calculation can quote the value it computed.
      const readable = fields.filter((field) => access.canRead(field.id));
      return scanIssues(db, typeId, readable, registry, [
        eq(table.workspaceId, workspaceId),
        eq(table.appId, appId),
        ...access.rowConditions,
      ]);
    },
  );

  /** Single entry (detail view). */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/entries/:entryId",
    { schema: { summary: "Get a record", zodResponse: { 200: entryDetailSchema } } },
    async (request, reply) => {
      const { workspaceId, appId, entryId } = request.params as {
        workspaceId: string;
        appId: string;
        entryId: string;
      };
      const typeId = requiredTypeId(request);
      if (!typeId) return reply.code(400).send({ error: "typeId query param is required" });
      const { db } = await dataDbForWorkspace(workspaceId);
      const table = entryTableFor(typeId);
      // `requireAppAccess` has already refused a `typeId` from another app —
      // the hole this and the other single-record routes used to be. The app
      // in the predicate is the second lock on the same door, kept on every
      // record read and write here because it costs nothing.
      const [entry] = await db
        .select()
        .from(table)
        .where(
          and(eq(table.workspaceId, workspaceId), eq(table.appId, appId), eq(table.id, entryId)),
        )
        .limit(1);
      if (!entry) return reply.code(404).send({ error: "entry not found" });
      const detailConfig = await typeConfigOf(db, workspaceId, typeId);
      if (typeAccessDenied(detailConfig, currentRole(request), "read"))
        return reply.code(403).send({ error: "you don't have access to this data type" });
      if (
        ownRowsOnly(detailConfig, currentRole(request), "read") &&
        entry.createdBy !== currentUserId(request)
      )
        return reply.code(403).send({ error: "you can only view records you created" });
      const fields = await fieldsOfType(db, workspaceId, typeId);
      const scrubbed = toWire(entry, {
        fields,
        registry,
        typeId,
        role: currentRole(request),
        withI18n: true,
      });
      const { entryIdsByType, userIds } = collectRefIds(fields, [
        scrubbed as { data: Record<string, unknown> },
      ]);
      const [refs, users] = await Promise.all([
        labelEntries(
          db,
          workspaceId,
          entryIdsByType,
          currentRole(request),
          currentUserId(request),
          fullPathTypeIds(fields),
        ),
        labelUsers(userIds),
      ]);
      return { entry: scrubbed, refs, users };
    },
  );

  /** Audit trail of an entry (legacy *_history), newest first. */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/entries/:entryId/history",
    {
      schema: {
        summary: "A record's audit trail, newest first",
        zodResponse: { 200: z.array(entryHistoryItemSchema) },
      },
    },
    async (request, reply) => {
      const { workspaceId, appId, entryId } = request.params as {
        workspaceId: string;
        appId: string;
        entryId: string;
      };
      const { db } = await dataDbForWorkspace(workspaceId);
      const rows = await db
        .select()
        .from(dataSchema.entriesHistory)
        .where(
          and(
            eq(dataSchema.entriesHistory.workspaceId, workspaceId),
            eq(dataSchema.entriesHistory.entryId, entryId),
            // History is one table per workspace, so the app in the path is
            // only a boundary if it is asked for: without this, naming an
            // unrestricted app read a restricted one's audit trail.
            inArray(dataSchema.entriesHistory.typeId, tablesOfApp(db, workspaceId, appId)),
          ),
        )
        .orderBy(desc(dataSchema.entriesHistory.changedAt))
        .limit(50);
      const typeId = rows[0]?.typeId;
      const role = currentRole(request);
      if (typeId) {
        // B165 — a snapshot is the record, so it is read by whoever may read
        // the record. A deleted one has nobody left to say whose it was, so a
        // role held to its own records is not shown it.
        const config = await typeConfigOf(db, workspaceId, typeId);
        if (typeAccessDenied(config, role, "read"))
          return reply.code(403).send({ error: "you don't have access to this data type" });
        if (ownRowsOnly(config, role, "read")) {
          const table = entryTableFor(typeId);
          const [record] = await db
            .select({ createdBy: table.createdBy })
            .from(table)
            .where(and(eq(table.workspaceId, workspaceId), eq(table.id, entryId)))
            .limit(1);
          if (record?.createdBy !== currentUserId(request))
            return reply.code(403).send({ error: "you can only view records you created" });
        }
      }
      const authors = rows.map((row) => row.changedBy);
      const automationIds = automationAuthors(authors);
      const connectorIds = connectorAuthors(authors);
      const [users, automations, connectors] = await Promise.all([
        labelUsers([...new Set(authors.filter(isPersonAuthor))]),
        // B153 — an automation's rows carry its workflow id, named here from
        // the same workspace's workflows.
        automationIds.length === 0
          ? Promise.resolve({} as Record<string, string>)
          : db
              .select({ id: dataSchema.workflows.id, name: dataSchema.workflows.name })
              .from(dataSchema.workflows)
              .where(
                and(
                  eq(dataSchema.workflows.workspaceId, workspaceId),
                  inArray(dataSchema.workflows.id, automationIds),
                ),
              )
              .then((found) => Object.fromEntries(found.map((row) => [row.id, row.name]))),
        // B154 — a connector has no name of its own; its source's label is
        // what the connector list shows, so it is what its rows say.
        connectorIds.length === 0
          ? Promise.resolve({} as Record<string, string>)
          : db
              .select({ id: dataSchema.connectors.id, kind: dataSchema.connectors.kind })
              .from(dataSchema.connectors)
              .where(
                and(
                  eq(dataSchema.connectors.workspaceId, workspaceId),
                  inArray(dataSchema.connectors.id, connectorIds),
                ),
              )
              .then((found) =>
                Object.fromEntries(
                  found.map((row) => [row.id, registry.getConnector(row.kind)?.label ?? row.kind]),
                ),
              ),
      ]);
      const fields = typeId ? await fieldsOfType(db, workspaceId, typeId) : [];
      return rows.map((row) => {
        const author = historyAuthor(row.changedBy, users, automations, connectors);
        return {
          id: row.id,
          action: row.action,
          changedAt: row.changedAt,
          changedByLabel: author.label,
          changedByKind: author.kind,
          // B142: the custom domain the change was made through, if any.
          viaDomain: row.viaDomain,
          data: scrubEntryData(fields, fromStorage(fields, row.data), role),
        };
      });
    },
  );

  /** Restore a snapshot: writes the historic data through the normal update path. */
  app.post(
    "/workspaces/:workspaceId/applications/:appId/entries/:entryId/restore/:historyId",
    {
      // Rolling a record back to a snapshot rewrites its values: an edit.
      ...requireDataCapability("data.edit"),
      schema: {
        summary: "Restore a record to a prior snapshot",
        zodResponse: { 200: entrySchema },
      },
    },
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
            inArray(dataSchema.entriesHistory.typeId, tablesOfApp(db, workspaceId, appId)),
          ),
        )
        .limit(1);
      if (!snapshot) return reply.code(404).send({ error: "snapshot not found" });
      // The snapshot names the record's table: `entries_history` keeps its
      // `type_id` column (§6 — history stays one table per workspace), so this
      // route needs nothing extra from the caller.
      const table = entryTableFor(snapshot.typeId);
      const [existing] = await db
        .select()
        .from(table)
        .where(
          and(eq(table.workspaceId, workspaceId), eq(table.appId, appId), eq(table.id, entryId)),
        )
        .limit(1);
      if (!existing) return reply.code(404).send({ error: "entry no longer exists" });
      // B165 — an edit, so an edit's questions.
      const restoreConfig = await typeConfigOf(db, workspaceId, snapshot.typeId);
      if (typeAccessDenied(restoreConfig, currentRole(request), "write"))
        return reply.code(403).send({ error: "you don't have permission to edit this data type" });
      if (
        ownRowsOnly(restoreConfig, currentRole(request), "write") &&
        existing.createdBy !== currentUserId(request)
      )
        return reply.code(403).send({ error: "you can only edit records you created" });

      const fields = await fieldsOfType(db, workspaceId, snapshot.typeId);
      const aclErrors = lockedFieldErrors(
        fields,
        fromStorage(fields, existing.data),
        fromStorage(fields, snapshot.data),
        currentRole(request),
      );
      if (aclErrors.length > 0) return reply.code(403).send({ errors: aclErrors });
      const restored = prepareEntryData(fields, fromStorage(fields, snapshot.data), registry, {
        isCreate: false,
        // Stored values, not typed ones: nobody's wall clock is in them.
        zone: await resolveScopeZone(workspaceId),
        workspaceZone: await resolveScopeZone(workspaceId),
      });
      // Re-validate: constraints (required/pattern/unique) may have been added
      // since the snapshot, so a historic value could now be invalid.
      const restoreErrors = validateEntryData(
        fields,
        restored,
        registry,
        await writeRulesOf(db, workspaceId, snapshot.typeId),
      );
      if (restoreErrors.length > 0) return reply.code(422).send({ errors: restoreErrors });
      const restoreUnique = await uniqueConstraintErrors(
        db,
        workspaceId,
        snapshot.typeId,
        fields,
        restored,
        entryId,
      );
      if (restoreUnique.length > 0) return reply.code(422).send({ errors: restoreUnique });
      // A restored snapshot is a write like any other: bringing back last
      // week's amounts must not unbalance a since-posted group.
      const restoreAggregates = await aggregateRuleErrors(
        db,
        workspaceId,
        { typeId: snapshot.typeId, entryId, parentId: existing.parentId, data: restored },
        registry,
      );
      if (restoreAggregates.length > 0) return reply.code(422).send({ errors: restoreAggregates });
      // A settled record cannot be rolled back into either.
      const restorePeriod = await periodLockErrors(db, workspaceId, {
        typeId: snapshot.typeId,
        entryId,
        parentId: existing.parentId,
        data: restored,
        storedData: fromStorage(fields, existing.data),
      });
      if (restorePeriod.length > 0) return reply.code(422).send({ errors: restorePeriod });
      recordEntryHistory(db, {
        workspaceId,
        entryId,
        typeId: snapshot.typeId,
        action: "restored",
        data: existing.data,
        changedBy: currentUserId(request),
      });
      const [updated] = await db
        .update(table)
        .set({
          data: toStorage(fields, restored),
          updatedBy: currentUserId(request),
          updatedAt: new Date(),
        })
        .where(
          and(eq(table.workspaceId, workspaceId), eq(table.appId, appId), eq(table.id, entryId)),
        )
        .returning();
      // A rolled-back body is a rewritten body: the embeds it had a week ago
      // are the embeds it has now.
      await indexLinks(
        db,
        { workspaceId, appId, entryId, typeId: snapshot.typeId },
        referencesInData(toStorage(fields, restored)),
      );
      bus.publish({
        scope: "entries",
        action: "updated",
        workspaceId,
        appId,
        typeId: snapshot.typeId,
        id: entryId,
      });
      scheduleRecompute({ db }, registry, {
        workspaceId,
        appId,
        typeId: snapshot.typeId,
        entryId,
        before: existing.data,
      });
      // Decoded on the way out, like every other record response. The row came
      // back from `.returning()` keyed by storage key, and handing that to a
      // client is the quiet version of this milestone's mistake — no cast is
      // involved, so nothing complains; the client just sees keys it has never
      // heard of and shows an empty record.
      return (
        updated &&
        toWire(updated, {
          fields,
          registry,
          typeId: snapshot.typeId,
          role: currentRole(request),
          withI18n: true,
        })
      );
    },
  );

  /** Entries elsewhere that reference this one, grouped by referencing field. */
  app.get(
    "/workspaces/:workspaceId/applications/:appId/entries/:entryId/backlinks",
    {
      schema: {
        summary: "Entries elsewhere that reference this one",
        zodResponse: { 200: z.array(backlinkGroupSchema) },
      },
    },
    async (request, reply) => {
      const { workspaceId, appId, entryId } = request.params as {
        workspaceId: string;
        appId: string;
        entryId: string;
      };
      const typeId = requiredTypeId(request);
      if (!typeId) return reply.code(400).send({ error: "typeId query param is required" });
      const { db } = await dataDbForWorkspace(workspaceId);
      const table = entryTableFor(typeId);
      const [entry] = await db
        .select({ id: table.id })
        .from(table)
        .where(
          and(eq(table.workspaceId, workspaceId), eq(table.appId, appId), eq(table.id, entryId)),
        )
        .limit(1);
      if (!entry) return reply.code(404).send({ error: "entry not found" });
      const readable = await readableEntry(db, {
        workspaceId,
        appId,
        typeId,
        entryId,
        role: currentRole(request),
        userId: currentUserId(request),
      });
      if (!readable.ok) return reply.code(readable.status).send({ error: readable.error });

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
            sql`config->>'targetTypeId' = ${typeId}`,
          ),
        );

      const groups = [];
      for (const field of relationFields) {
        if (!field.parentId) continue;
        // This loop already iterated the *referencing fields*, and each names
        // the table it belongs to — so backlinks got faster under table-per-
        // type rather than needing rework (DESIGN-STORAGE.md §9b).
        const sourceTable = entryTableFor(field.parentId);
        // B165 — each referencing table has rules of its own, and being
        // allowed to open this record says nothing about them.
        const sourceConfig = await typeConfigOf(db, workspaceId, field.parentId);
        const sourceFields = await fieldsOfType(db, workspaceId, field.parentId);
        const access = entryReadAccess(
          field.parentId,
          sourceConfig,
          sourceFields,
          currentRole(request),
          currentUserId(request),
        );
        if (access.denied || !access.canRead(field.id)) continue;
        const matches = await db
          .select()
          .from(sourceTable)
          .where(
            and(
              eq(sourceTable.workspaceId, workspaceId),
              ...access.rowConditions,
              field.kind === "multiselect"
                ? sql`data->${storageKeyOf(field)} @> ${JSON.stringify([entryId])}::jsonb`
                : sql`data->>${storageKeyOf(field)} = ${entryId}`,
            ),
          )
          .limit(50);
        if (matches.length === 0) continue;
        const labelZone = await resolveScopeZone(workspaceId);
        const [sourceType] = await db
          .select({ name: types.name })
          .from(types)
          .where(eq(types.id, field.parentId))
          .limit(1);
        groups.push({
          fieldId: field.id,
          fieldName: field.name,
          tableId: field.parentId,
          tableName: sourceType?.name ?? "?",
          entries: matches.map((match) => ({
            id: match.id,
            label: displayValueOf(
              sourceFields,
              access.scrub(fromStorage(sourceFields, match.data)),
              registry,
              match.id,
              labelZone,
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
    {
      // Rewrites computed values across every record of the table.
      ...requireDataCapability("data.edit"),
      schema: {
        summary: "Re-evaluate computed fields on every record of a type",
        zodResponse: { 200: recalculateResultSchema },
      },
    },
    async (request) => {
      const { workspaceId, appId, typeId } = request.params as {
        workspaceId: string;
        appId: string;
        typeId: string;
      };
      const connection = await dataDbForWorkspace(workspaceId);
      const { db } = connection;
      const fields = await fieldsOfType(db, workspaceId, typeId);
      const table = entryTableFor(typeId);
      const rows = await db
        .select({ id: table.id })
        .from(table)
        .where(and(eq(table.workspaceId, workspaceId), eq(table.appId, appId)))
        .limit(1000);
      let updated = 0;
      for (const { id } of rows) {
        // Each record is read when its turn comes, not all thousand up
        // front: recalculating a table takes long enough for people to edit
        // it meanwhile, and a record rewritten from a read that old takes
        // their edits back (versionedWrite.ts). Read late, written only at
        // the version read, and done again if that has moved.
        const outcome = await redoWhileChanged(async () => {
          const [row] = await db
            .select({ parentId: table.parentId, data: table.data, version: rowVersion(table) })
            .from(table)
            .where(and(eq(table.workspaceId, workspaceId), eq(table.id, id)))
            .limit(1);
          if (!row) return "gone";
          const currentData = fromStorage(fields, row.data);
          const computeContext = needsComputeContext(fields)
            ? await resolveComputeContext(
                db,
                workspaceId,
                typeId,
                fields,
                currentData,
                row.parentId,
                { entryId: id, appId },
              )
            : undefined;
          const recomputed = prepareEntryData(fields, currentData, registry, {
            isCreate: false,
            zone: await resolveScopeZone(workspaceId),
            workspaceZone: await resolveScopeZone(workspaceId),
            computeContext,
            // The one explicit-recalculation path: manual-mode fields compute
            // here and only here. Init-mode fields still don't — an explicit
            // recalculation must not destroy their hand corrections.
            phase: "recalculate",
          });
          if (JSON.stringify(recomputed) === JSON.stringify(currentData)) return "unchanged";
          const written = await db
            .update(table)
            .set({ data: toStorage(fields, recomputed), updatedAt: new Date() })
            .where(
              and(
                eq(table.workspaceId, workspaceId),
                eq(table.id, id),
                atVersion(table, row.version),
              ),
            )
            .returning({ id: table.id });
          return written.length > 0 ? "written" : CHANGED_MEANWHILE;
        });
        // A record still changing after every attempt is being written by
        // somebody right now, and each of those writes computed it afresh.
        if (outcome === "written") updated++;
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

  /**
   * B32 — renumber a manual-order field (legacy `order`) across records.
   *
   * Dragging a row to a new position moves every row between the old and new
   * position too, which is why this is one endpoint rather than N PATCHes:
   * legacy shifted siblings with a single `$inc` for the same reason. The
   * whole renumber happens in one transaction, so a list is never observed
   * half-reordered.
   *
   * Positions are assigned 1…N over exactly the ids sent — the page the user
   * is looking at. Rows outside it keep their values, which is what makes
   * this safe to call from a filtered or paged view.
   */
  app.post(
    "/workspaces/:workspaceId/applications/:appId/types/:typeId/reorder",
    {
      // Renumbers a field on every record: an edit, in bulk.
      ...requireDataCapability("data.edit"),
      schema: { summary: "Renumber a manual-order field across records" },
    },
    async (request, reply) => {
      const { workspaceId, appId, typeId } = request.params as {
        workspaceId: string;
        appId: string;
        typeId: string;
      };
      const body = reorderSchema.parse(request.body);
      const { db } = await dataDbForWorkspace(workspaceId);

      const typeConfig = await typeConfigOf(db, workspaceId, typeId);
      if (typeAccessDenied(typeConfig, currentRole(request), "write"))
        return reply.code(403).send({ error: "you don't have permission to edit this data type" });

      const fields = await fieldsOfType(db, workspaceId, typeId);
      const field = fields.find((candidate) => candidate.id === body.fieldId);
      if (field?.kind !== "order")
        return reply.code(400).send({ error: "fieldId must name an order field on this type" });
      // Read-only and role-restricted fields refuse a drag exactly as they
      // refuse a form save — the gesture is not a loophole.
      const aclErrors = lockedFieldErrors(fields, {}, { [field.id]: 1 }, currentRole(request));
      if (aclErrors.length > 0) return reply.code(403).send({ errors: aclErrors });
      if ((field.config as { readOnly?: boolean } | null)?.readOnly === true)
        return reply.code(403).send({ error: "this field is read-only" });

      const table = entryTableFor(typeId);
      const key = storageKeyOf(field);
      const ownScope = ownRowsOnly(typeConfig, currentRole(request), "write")
        ? eq(table.createdBy, currentUserId(request))
        : undefined;
      await db.transaction(async (tx) => {
        for (const [index, entryId] of body.orderedIds.entries()) {
          await tx
            .update(table)
            .set({
              data: sql`jsonb_set(${table.data}, ARRAY[${key}], to_jsonb(${index + 1}::int))`,
              updatedBy: currentUserId(request),
              updatedAt: new Date(),
            })
            .where(
              and(
                eq(table.workspaceId, workspaceId),
                eq(table.appId, appId),
                eq(table.id, entryId),
                ...(ownScope ? [ownScope] : []),
              ),
            );
        }
      });
      bus.publish({ scope: "entries", action: "updated", workspaceId, appId, typeId });
      logAction({
        userId: currentUserId(request),
        workspaceId,
        kind: "entries.reordered",
        detail: { appId, typeId, fieldId: field.id, count: body.orderedIds.length },
      });
      return reply.code(204).send();
    },
  );

  app.post(
    "/workspaces/:workspaceId/applications/:appId/entries",
    {
      ...requireDataCapability("data.create"),
      schema: {
        summary: "Create a record",
        description:
          "Values are keyed by field id and validated by each field kind's plugin. " +
          "Formulas, defaults and unique constraints are applied server-side.",
        zodBody: createEntrySchema,
        zodResponse: { 201: entrySchema },
      },
    },
    async (request, reply) => {
      const { workspaceId, appId } = request.params as { workspaceId: string; appId: string };
      const body = createEntrySchema.parse(request.body);
      const connection = await dataDbForWorkspace(workspaceId);
      const { db } = connection;

      // Nesting rules: entries of a nested table require a parent entry of
      // the enclosing table; root-table entries must not carry one. M60 pages
      // are the one exception — a page container is its own table (like any
      // root table) but its entries nest under a SIBLING entry of the same
      // type, forming the page tree, so their parentId is checked against
      // their own table instead of an enclosing one.
      const [typeNode] = await db
        .select({
          parentId: types.parentId,
          kind: types.kind,
          name: types.name,
          config: types.config,
          storageKey: types.storageKey,
        })
        .from(types)
        .where(and(eq(types.workspaceId, workspaceId), eq(types.id, body.typeId)))
        .limit(1);
      if (!typeNode) return reply.code(404).send({ error: "type not found" });
      if (typeAccessDenied(typeNode.config, currentRole(request), "write"))
        return reply
          .code(403)
          .send({ error: "you don't have permission to add to this data type" });
      if (typeNode.kind === PAGE_KIND) {
        if (body.parentId) {
          const pageTable = entryTableFor(body.typeId);
          const [parent] = await db
            .select({ id: pageTable.id })
            .from(pageTable)
            .where(and(eq(pageTable.workspaceId, workspaceId), eq(pageTable.id, body.parentId)))
            .limit(1);
          if (!parent) return reply.code(404).send({ error: "parent page not found" });
        }
      } else if (typeNode.parentId === null && body.parentId) {
        return reply.code(400).send({ error: "root-table entries cannot have a parent" });
      } else if (typeNode.parentId !== null) {
        if (!body.parentId)
          return reply.code(400).send({ error: "entries of a nested table require parentId" });
        // The parent belongs to the enclosing TABLE, which `types.parentId`
        // names — so "does the parent exist" and "is it of the right table"
        // become the same question, answered by looking in one table.
        const parentTable = entryTableFor(typeNode.parentId);
        const [parent] = await db
          .select({ id: parentTable.id })
          .from(parentTable)
          .where(and(eq(parentTable.workspaceId, workspaceId), eq(parentTable.id, body.parentId)))
          .limit(1);
        if (!parent)
          return reply.code(404).send({ error: "parent entry not found in the enclosing table" });
        // Cardinality (legacy appTypeObjectConstraints): a sub-table can cap
        // how many rows one parent may have.
        const tooMany = await addChildRefusal(
          db,
          workspaceId,
          { id: body.typeId, name: typeNode.name, config: typeNode.config },
          body.parentId,
        );
        if (tooMany) return reply.code(422).send({ errors: [{ message: tooMany }] });
      }

      const quotaError = await entryQuotaError(db, workspaceId, 1);
      if (quotaError) return reply.code(403).send({ error: quotaError });

      const fields = await fieldsOfType(db, workspaceId, body.typeId);
      const aclErrors = lockedFieldErrors(fields, {}, body.data, currentRole(request));
      if (aclErrors.length > 0) return reply.code(403).send({ errors: aclErrors });
      const computeContext = needsComputeContext(fields)
        ? await resolveComputeContext(
            db,
            workspaceId,
            body.typeId,
            fields,
            body.data,
            body.parentId ?? null,
          )
        : undefined;
      const data = prepareEntryData(fields, body.data, registry, {
        isCreate: true,
        computeContext,
        actorId: currentUserId(request),
        zone: await resolveRequestZone(request, workspaceId),
        workspaceZone: await resolveScopeZone(workspaceId),
      });
      await applySequences(workspaceId, fields, data, { parentId: body.parentId ?? null });
      const errors = validateEntryData(
        fields,
        data,
        registry,
        await writeRulesOf(db, workspaceId, body.typeId),
      );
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
      // would let both pass). Aggregate rules ride the same transaction — a
      // line added to a posted journal entry has to be summed against the
      // group nobody else is changing.
      const table = entryTableFor(body.typeId);
      const created = await db.transaction(async (tx) => {
        const uniqueErrors = await enforceUniqueInTx(tx, workspaceId, body.typeId, fields, data);
        if (uniqueErrors.length > 0) return { uniqueErrors };
        const aggregateErrors = await aggregateRuleErrors(
          tx,
          workspaceId,
          { typeId: body.typeId, entryId: null, parentId: body.parentId ?? null, data },
          registry,
        );
        if (aggregateErrors.length > 0) return { uniqueErrors: aggregateErrors };
        const periodErrors = await periodLockErrors(tx, workspaceId, {
          typeId: body.typeId,
          entryId: null,
          parentId: body.parentId ?? null,
          data,
        });
        if (periodErrors.length > 0) return { uniqueErrors: periodErrors };
        const [row] = await tx
          .insert(table)
          .values({
            workspaceId,
            appId,
            parentId: body.parentId ?? null,
            data: toStorage(fields, data),
            i18n: i18nToStorage(fields, i18n),
            createdBy: currentUserId(request),
          })
          .returning();
        if (!row) throw new Error("insert returned no row");
        return {
          entry: toWire(row, {
            fields,
            registry,
            typeId: body.typeId,
            role: currentRole(request),
            withI18n: true,
          }),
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
      // M60 P2: what this record's body points at, so the records it points at
      // can say who links to them.
      await indexLinks(
        db,
        { workspaceId, appId, entryId: entry.id, typeId: body.typeId },
        referencesInData(toStorage(fields, data)),
      );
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
      ...requireDataCapability("data.edit"),
      schema: {
        summary: "Update a record",
        description: "Partial update: only the field ids present in `data` are changed.",
        zodBody: updateEntrySchema,
        zodResponse: { 200: entrySchema },
      },
    },
    /**
     * `attempt` is this handler calling itself (B93). An edit names the
     * fields it changes and is merged into the record — which has to mean the
     * record as it is when the write lands, and for the dozen awaits between
     * the read here and the write below, it did not. The write carries the
     * version it read and is done again from the read if that has moved:
     * `modules/entries/versionedWrite.ts` has the whole of why, and what
     * was rejected.
     *
     * By recursion rather than `redoWhileChanged`, because this handler
     * answers from a dozen places along the way and each of those is a
     * `return reply…` that a closure would have to smuggle out.
     */
    async function updateEntry(request, reply, attempt = 0): Promise<unknown> {
      const { workspaceId, appId, entryId } = request.params as {
        workspaceId: string;
        appId: string;
        entryId: string;
      };
      const body = updateEntrySchema.parse(request.body);
      const typeId = requiredTypeId(request);
      if (!typeId) return reply.code(400).send({ error: "typeId query param is required" });
      const connection = await dataDbForWorkspace(workspaceId);
      const { db } = connection;

      const table = entryTableFor(typeId);
      const [found] = await db
        .select({ entry: table, version: rowVersion(table) })
        .from(table)
        .where(
          and(eq(table.workspaceId, workspaceId), eq(table.appId, appId), eq(table.id, entryId)),
        )
        .limit(1);
      const existing = found?.entry;
      if (!found || !existing) return reply.code(404).send({ error: "entry not found" });
      const editConfig = await typeConfigOf(db, workspaceId, typeId);
      if (typeAccessDenied(editConfig, currentRole(request), "write"))
        return reply.code(403).send({ error: "you don't have permission to edit this data type" });
      if (
        ownRowsOnly(editConfig, currentRole(request), "write") &&
        existing.createdBy !== currentUserId(request)
      )
        return reply.code(403).send({ error: "you can only edit records you created" });

      const fields = await fieldsOfType(db, workspaceId, typeId);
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
        ? await resolveComputeContext(
            db,
            workspaceId,
            typeId,
            fields,
            mergedInput,
            existing.parentId,
            { entryId, appId },
          )
        : undefined;
      const merged = prepareEntryData(fields, mergedInput, registry, {
        isCreate: false,
        // A wall clock in the PATCH is the writer's (B110, #391).
        zone: await resolveRequestZone(request, workspaceId),
        workspaceZone: await resolveScopeZone(workspaceId),
        computeContext,
      });
      const errors = validateEntryData(
        fields,
        merged,
        registry,
        await writeRulesOf(db, workspaceId, typeId),
      );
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
      // Aggregate rules ride the same transaction, in both roles this write
      // can play: as a line changing a guarded group's sums, and as a parent
      // moving into the guarded state (posting).
      const result = await db.transaction(async (tx) => {
        const uniqueErrors = await enforceUniqueInTx(
          tx,
          workspaceId,
          typeId,
          fields,
          merged,
          entryId,
        );
        if (uniqueErrors.length > 0) return { uniqueErrors };
        const aggregateErrors = await aggregateRuleErrors(
          tx,
          workspaceId,
          { typeId, entryId, parentId: existing.parentId, data: merged },
          registry,
        );
        if (aggregateErrors.length > 0) return { uniqueErrors: aggregateErrors };
        const periodErrors = await periodLockErrors(tx, workspaceId, {
          typeId,
          entryId,
          parentId: existing.parentId,
          data: merged,
          storedData: fromStorage(fields, existing.data),
        });
        if (periodErrors.length > 0) return { uniqueErrors: periodErrors };
        const [row] = await tx
          .update(table)
          .set({
            data: toStorage(fields, merged),
            i18n: i18nToStorage(fields, nextI18n ?? {}),
            updatedBy: currentUserId(request),
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(table.workspaceId, workspaceId),
              eq(table.appId, appId),
              eq(table.id, entryId),
              // Still the version read at the top.
              atVersion(table, found.version),
            ),
          )
          .returning();
        if (!row) return { changedMeanwhile: true as const };
        return {
          updated: toWire(row, {
            fields,
            registry,
            typeId,
            role: currentRole(request),
            withI18n: true,
          }),
        };
      });
      if ("changedMeanwhile" in result) {
        // Changed, or deleted — the next read says which (a 404 if deleted).
        if (attempt < WRITE_ATTEMPTS - 1)
          return updateEntry.call(this, request, reply, attempt + 1);
        return reply
          .code(409)
          .send({ error: "this record kept changing while it was being saved — try again" });
      }
      if ("uniqueErrors" in result) return reply.code(422).send({ errors: result.uniqueErrors });
      const updated = result.updated;

      bus.publish({
        scope: "entries",
        action: "updated",
        workspaceId,
        appId,
        typeId: typeId,
        id: entryId,
      });
      triggerWorkflows(
        "entryUpdated",
        { workspaceId, appId, typeId: typeId, entryId, data: merged, depth: 0 },
        connection,
      );
      scheduleRecompute(connection, registry, {
        workspaceId,
        appId,
        typeId: typeId,
        entryId,
        before: existing.data,
      });
      scheduleEnrichment(connection, { workspaceId, appId, typeId: typeId, entryId });
      recordEntryHistory(db, {
        workspaceId,
        entryId,
        typeId: typeId,
        action: "updated",
        data: existing.data, // snapshot BEFORE the change
        changedBy: currentUserId(request),
      });
      // The body may have gained or lost an embed, so the index is rewritten
      // from the merged record rather than diffed against the patch.
      await indexLinks(
        db,
        { workspaceId, appId, entryId, typeId },
        referencesInData(toStorage(fields, merged)),
      );
      return updated;
    },
  );

  app.delete(
    "/workspaces/:workspaceId/applications/:appId/entries/:entryId",
    requireDataCapability("data.delete"),
    async (request, reply) => {
      const { workspaceId, appId, entryId } = request.params as {
        workspaceId: string;
        appId: string;
        entryId: string;
      };
      const typeId = requiredTypeId(request);
      if (!typeId) return reply.code(400).send({ error: "typeId query param is required" });
      const { db } = await dataDbForWorkspace(workspaceId);
      const table = entryTableFor(typeId);
      const [target] = await db
        .select({ createdBy: table.createdBy, parentId: table.parentId, data: table.data })
        .from(table)
        .where(
          and(eq(table.workspaceId, workspaceId), eq(table.appId, appId), eq(table.id, entryId)),
        )
        .limit(1);
      if (!target) return reply.code(404).send({ error: "entry not found" });
      // A settled record cannot be deleted; a line settles with its parent.
      // Direct deletes only — a cascade cannot start from a frozen parent.
      const periodRefused = await periodDeleteRefusal(db, workspaceId, typeId, [
        { data: target.data, parentId: target.parentId },
      ]);
      if (periodRefused) return reply.code(422).send({ errors: [{ message: periodRefused }] });
      const deleteConfig = await typeConfigOf(db, workspaceId, typeId);
      if (typeAccessDenied(deleteConfig, currentRole(request), "write"))
        return reply
          .code(403)
          .send({ error: "you don't have permission to delete from this data type" });
      if (
        ownRowsOnly(deleteConfig, currentRole(request), "write") &&
        target.createdBy !== currentUserId(request)
      )
        return reply.code(403).send({ error: "you can only delete records you created" });

      // Cardinality's floor, enforced where it can be: this record leaving its
      // parent with too few. Only a direct delete — the cascade below removes
      // children *with* their parent, and a rule about how many children a
      // parent has does not apply to one that is going away.
      if (target.parentId) {
        const [childType] = await db
          .select({ name: types.name, config: types.config })
          .from(types)
          .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
          .limit(1);
        const tooFew = childType
          ? await removeChildrenRefusal(
              db,
              workspaceId,
              { id: typeId, name: childType.name, config: childType.config },
              new Map([[target.parentId, 1]]),
            )
          : null;
        if (tooFew) return reply.code(422).send({ errors: [{ message: tooFew }] });

        // Aggregate rules: removing a line from a posted group must not
        // unbalance it. Same direct-delete-only scope as the floor above.
        const unbalanced = await deleteAggregateErrors(
          db,
          workspaceId,
          typeId,
          new Map([[target.parentId, [entryId]]]),
          registry,
        );
        if (unbalanced) return reply.code(422).send({ errors: [{ message: unbalanced }] });
      }

      // M60: a page's descendants are entries of its OWN type (the page tree
      // nests via parentId among siblings), not of a child type — so the BFS
      // below also self-walks this one type when it is a page container.
      const [rootNode] = await db
        .select({ kind: types.kind })
        .from(types)
        .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
        .limit(1);
      const isPageTree = rootNode?.kind === PAGE_KIND;

      // Cascade: nested child records go with their parent (BFS, capped).
      //
      // The walk is over the TYPE tree, not over rows: a child record's type is
      // a sub-table of its parent's type, so each level of the BFS knows which
      // tables to look in before it looks. Rows are grouped per table on the
      // way down, which is also how they are deleted.
      const doomed = new Map<string, { id: string; createdBy: string | null }[]>();
      doomed.set(typeId, [{ id: entryId, createdBy: target.createdBy }]);
      let frontier: { typeId: string; ids: string[] }[] = [{ typeId, ids: [entryId] }];
      let total = 1;
      while (frontier.length > 0 && total < 5000) {
        const next: { typeId: string; ids: string[] }[] = [];
        for (const level of frontier) {
          const childTypeIds = await childTableTypeIdsOf(db, workspaceId, level.typeId);
          // A page's own type is its own "child" here — sub-pages live in the
          // same table as their parent page.
          for (const childTypeId of isPageTree && level.typeId === typeId
            ? [...childTypeIds, typeId]
            : childTypeIds) {
            const childTable = entryTableFor(childTypeId);
            const children = await db
              .select({ id: childTable.id, createdBy: childTable.createdBy })
              .from(childTable)
              .where(
                and(
                  eq(childTable.workspaceId, workspaceId),
                  inArray(childTable.parentId, level.ids),
                ),
              );
            if (children.length === 0) continue;
            doomed.set(childTypeId, [...(doomed.get(childTypeId) ?? []), ...children]);
            next.push({ typeId: childTypeId, ids: children.map((child) => child.id) });
            total += children.length;
          }
        }
        frontier = next;
      }

      // Row-level security applies to the cascade too: a member must not delete
      // child records created by someone else. Check each descendant against its
      // own type's rowLevel config (cached), and refuse the whole delete rather
      // than partially delete, if any is owned by another user.
      if (!roleAtLeast(currentRole(request), "admin")) {
        for (const [childTypeId, rows] of doomed) {
          // The root entry's own ownership was already checked above. For a
          // page tree its descendants share this same bucket (self-nesting),
          // so only the root id itself is exempt here — everything else in
          // the bucket still needs checking.
          const toCheck = childTypeId === typeId ? rows.filter((row) => row.id !== entryId) : rows;
          if (toCheck.length === 0) continue;
          const config = await typeConfigOf(db, workspaceId, childTypeId);
          if (!ownRowsOnly(config, currentRole(request), "write")) continue;
          if (toCheck.some((row) => row.createdBy !== currentUserId(request))) {
            return reply
              .code(403)
              .send({ error: "this record has child records created by another user" });
          }
        }
      }

      let cascaded = 0;
      let removedTarget = false;
      const goneIds: string[] = [];
      const goneRows: RecomputeEvent[] = [];
      for (const [doomedTypeId, rows] of doomed) {
        const doomedTable = entryTableFor(doomedTypeId);
        const gone = await db
          .delete(doomedTable)
          .where(
            and(
              eq(doomedTable.workspaceId, workspaceId),
              inArray(
                doomedTable.id,
                rows.map((row) => row.id),
              ),
            ),
          )
          .returning({ id: doomedTable.id, data: doomedTable.data });
        for (const row of gone) {
          if (row.id === entryId) removedTarget = true;
          else cascaded++;
          goneIds.push(row.id);
          goneRows.push({
            workspaceId,
            appId,
            typeId: doomedTypeId,
            entryId: row.id,
            before: row.data,
          });
          recordEntryHistory(db, {
            workspaceId,
            entryId: row.id,
            typeId: doomedTypeId,
            action: "deleted",
            data: row.data,
            changedBy: currentUserId(request),
          });
          // The files the row held are now unreachable. Marked rather than
          // deleted: the history snapshot above can be rolled back, so the
          // sweep waits out a grace period before the objects go.
          markOrphans(workspaceId, fileUrlsIn(row.data));
        }
      }
      // Unlike the files, these go straight away: a deleted record cannot be
      // restored, so there is nothing left for a thread or a backlink to come
      // back to.
      await forgetEntryLinks(db, workspaceId, goneIds);
      await forgetComments(db, workspaceId, goneIds);
      if (!removedTarget) return reply.code(404).send({ error: "entry not found" });
      logAction({
        userId: currentUserId(request),
        workspaceId,
        kind: "entry.deleted",
        detail: { appId, entryId, cascaded },
      });

      bus.publish({
        scope: "entries",
        action: "deleted",
        workspaceId,
        appId,
        typeId,
        id: entryId,
      });
      scheduleRecompute({ db }, registry, goneRows);
      return reply.code(204).send();
    },
  );
}
