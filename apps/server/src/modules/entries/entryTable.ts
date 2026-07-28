import { type PgTableWithColumns, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import type { StoredData, StoredI18n } from "@simitless/core";
import { tableNameForType } from "./typeTables";

/**
 * The drizzle table object for one type's records.
 *
 * Step 5a creates the tables; this is how a query names one. Every data query
 * today reaches for the statically bound `dataSchema.entries`, and that binding
 * is what has to become dynamic — DESIGN-STORAGE.md §9b, narrowed by the
 * correction there: the schema is already handled by the connection's
 * `search_path`, so the only thing left to resolve per query is *which table*.
 *
 * ## Cached, because a table object is not free and not per-request
 *
 * `pgTable` builds column objects and a symbol-keyed descriptor. A list request
 * that resolved one per row would rebuild it hundreds of times for a value that
 * depends only on the type id. The cache is keyed by type id alone: the shape
 * is identical for every type, and the *schema* it resolves in comes from the
 * connection, not from the table object — which is precisely what makes one
 * cache safe across workspaces.
 *
 * ## No `type_id` column
 *
 * It existed to discriminate rows that now live in separate tables. Its absence
 * is deliberate and load-bearing: a query that still tries to filter by it
 * fails to compile rather than silently matching everything in the table.
 */

export type EntryTable = PgTableWithColumns<{
  name: string;
  schema: undefined;
  dialect: "pg";
  columns: Record<string, never>;
}>;

const cache = new Map<string, ReturnType<typeof buildEntryTable>>();

function buildEntryTable(typeId: string) {
  return pgTable(tableNameForType(typeId), {
    id: text("id").notNull(),
    workspaceId: text("workspace_id").notNull(),
    appId: text("app_id").notNull(),
    parentId: text("parent_id"),
    data: jsonb("data").notNull().default({}).$type<StoredData>(),
    i18n: jsonb("i18n").notNull().default({}).$type<StoredI18n>(),
    createdBy: text("created_by"),
    updatedBy: text("updated_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  });
}

/**
 * The table holding `typeId`'s records, unqualified.
 *
 * Unqualified on purpose: the connection's `search_path` resolves it to the
 * right workspace's schema (#148). A table object that named a schema would
 * have to be built per workspace *and* per type, and would reintroduce exactly
 * the leak the connection-keyed pool was designed to prevent.
 */
export function entryTableFor(typeId: string): ReturnType<typeof buildEntryTable> {
  let table = cache.get(typeId);
  if (!table) {
    table = buildEntryTable(typeId);
    cache.set(typeId, table);
  }
  return table;
}

/** Drop cached table objects. For tests, and for a type that has been deleted. */
export function forgetEntryTable(typeId?: string): void {
  if (typeId === undefined) cache.clear();
  else cache.delete(typeId);
}
