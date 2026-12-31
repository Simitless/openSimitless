import { dataSchema } from "@simitless/core";
import { and, eq, type SQL } from "drizzle-orm";
import type { DataDb } from "../../db/routing";
import { hiddenFieldIds, ownRowsOnly, scrubEntryData, typeAccessDenied } from "./acl";
import { entryTableFor } from "./entryTable";
import type { FieldRow } from "./validate";

const { types } = dataSchema;

/**
 * The three read-side access controls a type carries, resolved once for a role
 * and reused by every entry-reading surface (list/detail, exports, search,
 * reference-label resolution, dashboards, doc templates, portal reads).
 *
 * Historically these three checks were inlined in `routes/entries.ts` only, so
 * routes that read entries through another path (exports, collab, ref labels)
 * silently skipped them. Centralising here is the fix: a reader asks for
 * `entryReadAccess(...)` and then honours all three fields — `denied` (type
 * ACL), `rowConditions` (row-level security), and `scrub` (field ACL).
 */
export interface ReadAccess {
  /** True when the role may not read this type at all → caller returns 403 (or skips the table). */
  denied: boolean;
  /** Extra SQL predicates to AND into the type's own table query (row-level security). */
  rowConditions: SQL[];
  /** Remove field-ACL-hidden values from a row's data for this role. */
  scrub: (data: Record<string, unknown>) => Record<string, unknown>;
  /**
   * Whether a query may *name* this field — in an aggregate, a group key, a
   * sort or a filter.
   *
   * Distinct from `scrub`, and the distinction is the whole point: a response
   * can have a value removed from it, but a query that names a hidden column
   * has nothing to remove. `max()` of it is a stored value, a group key IS the
   * value, and a filter on it answers questions about the column one bit at a
   * time. So naming is refused where returning is scrubbed.
   */
  canRead: (fieldId: string) => boolean;
}

/**
 * Resolve the read-side access controls for a type + role. `userId` is only
 * consulted when row-level security is active. `fields` are the type's field
 * rows (for the field-ACL scrub).
 *
 * `typeId` is what the row-level predicate is built against: with a table per
 * type, `created_by` belongs to a named table, and a condition built for one
 * table cannot be spliced into a query over another.
 */
export function entryReadAccess(
  typeId: string,
  typeConfig: unknown,
  fields: FieldRow[],
  role: string | undefined,
  userId: string,
): ReadAccess {
  const rowConditions: SQL[] = [];
  if (ownRowsOnly(typeConfig, role, "read")) {
    rowConditions.push(eq(entryTableFor(typeId).createdBy, userId));
  }
  const hidden = hiddenFieldIds(fields, role);
  return {
    denied: typeAccessDenied(typeConfig, role, "read"),
    rowConditions,
    scrub: (data) => scrubEntryData(fields, data, role),
    canRead: (fieldId) => !hidden.has(fieldId),
  };
}

/** Who is reading, for the surfaces that resolve a type they were not handed. */
export interface Reader {
  role: string | undefined;
  userId: string;
}

/**
 * The same three controls, for a type the caller has **discovered** rather
 * than been given — a document template recursing into a child table, a
 * renderer following a relation.
 *
 * Those walks reach a new type at every level, and each level is a fresh
 * access question: the reader may print an invoice and still not be allowed
 * to see the line items, or to see anybody's but their own. Resolving once at
 * the top and reusing it down the tree would answer the wrong question at
 * every level but the first.
 *
 * The type's fields come back with the access because the caller invariably
 * needs both and the load is the same round trip.
 */
export async function readAccessOfType(
  db: DataDb,
  workspaceId: string,
  typeId: string,
  reader: Reader,
): Promise<ReadAccess & { fields: FieldRow[]; config: Record<string, unknown> }> {
  const [row] = await db
    .select({ config: types.config })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
    .limit(1);
  const fields = (await db
    .select({
      id: types.id,
      kind: types.kind,
      name: types.name,
      config: types.config,
      storageKey: types.storageKey,
    })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.parentId, typeId)))) as FieldRow[];
  // A type that does not exist carries no ACL, which reads as "not denied" —
  // safe here because the row query that follows has no table to find rows in.
  return {
    ...entryReadAccess(typeId, row?.config, fields, reader.role, reader.userId),
    fields,
    config: (row?.config ?? {}) as Record<string, unknown>,
  };
}

/**
 * What an action on a *selection* may touch (B165).
 *
 * Bulk edit, bulk delete and bulk email take their ids in the body, so the
 * table having shown somebody only their own rows is no protection: the same
 * questions the single-record routes ask have to be asked of the list. They
 * were not, and a member held to their own records could edit, delete or
 * email everybody's by naming them.
 *
 * `scope` goes into every query over the selection, the write included.
 */
export async function selectionAccess(
  db: DataDb,
  target: { workspaceId: string; appId: string; typeId: string },
  reader: Reader,
  mode: "read" | "write",
): Promise<ReadAccess & { fields: FieldRow[]; scope: SQL[] }> {
  const { workspaceId, appId, typeId } = target;
  const [row] = await db
    .select({ config: types.config })
    .from(types)
    .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
    .limit(1);
  const read = await readAccessOfType(db, workspaceId, typeId, reader);
  const table = entryTableFor(typeId);
  const scope = [eq(table.workspaceId, workspaceId), eq(table.appId, appId), ...read.rowConditions];
  if (mode === "write" && ownRowsOnly(row?.config, reader.role, "write"))
    scope.push(eq(table.createdBy, reader.userId));
  return {
    ...read,
    denied: read.denied || typeAccessDenied(row?.config, reader.role, mode),
    scope,
  };
}
