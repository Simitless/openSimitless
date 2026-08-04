import { dataSchema, ENTRY_HOLDING_KINDS, OBJECT_KIND, type StoredData } from "@simitless/core";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { DataDb } from "../../db/routing";
import { entryTableFor } from "./entryTable";
import { tableNameForType } from "./typeTables";

/**
 * Which tables a cross-type query has to visit.
 *
 * With one table per type, a query that is scoped to a workspace or an app
 * rather than to a type has no single table to name — DESIGN-STORAGE.md §7
 * lists them: the ⌘K search, backups, quota counts, admin totals. Every one of
 * them becomes "ask the schema which tables exist, then visit those".
 *
 * `types` is that answer and is already the only source of truth for it: a row
 * with `kind: "object"` is a table, and `ent_<id>` is where its records live
 * (`typeTables.ts`). Nothing is denormalised and there is no directory table —
 * §10 Q3 dropped `entry_index` and re-confirmed it, because every id a caller
 * holds arrives with a type beside it.
 */

const { types } = dataSchema;

/** The record-holding types of one app, in creation order. */
export async function tableTypeIdsOfApp(
  db: DataDb,
  workspaceId: string,
  appId: string,
): Promise<string[]> {
  const rows = await db
    .select({ id: types.id })
    .from(types)
    .where(
      and(
        eq(types.workspaceId, workspaceId),
        eq(types.appId, appId),
        inArray(types.kind, [...ENTRY_HOLDING_KINDS]),
      ),
    );
  return rows.map((row) => row.id);
}

/** The record-holding types of every app in a workspace. */
export async function tableTypeIdsOfWorkspace(db: DataDb, workspaceId: string): Promise<string[]> {
  const rows = await db
    .select({ id: types.id })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), inArray(types.kind, [...ENTRY_HOLDING_KINDS])));
  return rows.map((row) => row.id);
}

/** The record-holding types of several apps at once (⌘K over visible apps). */
export async function tableTypeIdsOfApps(
  db: DataDb,
  workspaceId: string,
  appIds: string[],
): Promise<{ id: string; appId: string; name: string; kind: string }[]> {
  if (appIds.length === 0) return [];
  return db
    .select({ id: types.id, appId: types.appId, name: types.name, kind: types.kind })
    .from(types)
    .where(
      and(
        eq(types.workspaceId, workspaceId),
        inArray(types.kind, [...ENTRY_HOLDING_KINDS]),
        inArray(types.appId, appIds),
      ),
    );
}

/**
 * The sub-tables nested directly inside a table.
 *
 * A child record's type is `types.parentId` of nothing more exotic than the
 * child type itself, so a cascade walks the type tree rather than looking a
 * row's type up by its id. §9b's correction: the schema already knows.
 */
export async function childTableTypeIdsOf(
  db: DataDb,
  workspaceId: string,
  typeId: string,
): Promise<string[]> {
  const rows = await db
    .select({ id: types.id })
    .from(types)
    .where(
      and(
        eq(types.workspaceId, workspaceId),
        eq(types.parentId, typeId),
        eq(types.kind, OBJECT_KIND),
      ),
    );
  return rows.map((row) => row.id);
}

/**
 * How many records a workspace holds, across every one of its tables.
 *
 * One statement, not one per table. The quota check runs on **every create**,
 * and a workspace with fifty tables would otherwise pay fifty round trips
 * before the insert it is guarding. Summing scalar subqueries keeps it at one,
 * and each subquery is an index-only count over a table that names itself.
 *
 * Table names are interpolated rather than bound because an identifier cannot
 * be a parameter; `tableNameForType` validates the type id against the TypeID
 * shape and refuses anything else, exactly as the DDL path does.
 */
export async function countEntriesOfTypes(
  db: DataDb,
  workspaceId: string,
  typeIds: string[],
): Promise<number> {
  if (typeIds.length === 0) return 0;
  const parts = typeIds.map(
    (typeId) =>
      sql`(SELECT count(*) FROM ${sql.raw(`"${tableNameForType(typeId)}"`)} WHERE workspace_id = ${workspaceId})`,
  );
  const [row] = await db.execute<{ total: string | number }>(
    sql`SELECT (${sql.join(parts, sql` + `)})::bigint AS total`,
  );
  return Number(row?.total ?? 0);
}

/** A row reached through a relation field, carrying the type it was read from. */
export interface ReferencedEntry {
  typeId: string;
  id: string;
  data: StoredData;
  createdBy: string | null;
  /** The referenced row's parent entry (B30 full-path labels read it). */
  parentId: string | null;
}

/**
 * Load the rows behind a page's relation values.
 *
 * One query per distinct target table, which is bounded by the number of
 * relation fields on the type being read — typically one or two — rather than
 * by the number of tables in the workspace (DESIGN-STORAGE.md §9b).
 *
 * Each row comes back tagged with the type it was read from, because the
 * caller has to decode it with *that* type's fields. Reading it with the
 * calling type's fields compiles, and silently maps values to the wrong
 * fields; carrying the type on the row is what makes the right answer the
 * easy one.
 */
export async function loadReferencedEntries(
  db: DataDb,
  workspaceId: string,
  idsByType: Map<string, string[]>,
): Promise<ReferencedEntry[]> {
  const out: ReferencedEntry[] = [];
  for (const [typeId, ids] of idsByType) {
    if (ids.length === 0) continue;
    const table = entryTableFor(typeId);
    const rows = await db
      .select({
        id: table.id,
        data: table.data,
        createdBy: table.createdBy,
        parentId: table.parentId,
      })
      .from(table)
      .where(and(eq(table.workspaceId, workspaceId), inArray(table.id, ids)));
    for (const row of rows) out.push({ typeId, ...row });
  }
  return out;
}
