import { eq, type SQL } from "drizzle-orm";
import { hiddenFieldIds, ownRowsOnly, scrubEntryData, typeAccessDenied } from "./acl";
import { entryTableFor } from "./entryTable";
import type { FieldRow } from "./validate";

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
