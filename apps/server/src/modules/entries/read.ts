import { eq, type SQL } from "drizzle-orm";
import { dataSchema } from "@simitless/core";
import { ownRowsOnly, scrubEntryData, typeAccessDenied } from "./acl";
import type { FieldRow } from "./validate";

const { entries } = dataSchema;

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
  /** Extra SQL predicates to AND into an `entries` query (row-level security). */
  rowConditions: SQL[];
  /** Remove field-ACL-hidden values from a row's data for this role. */
  scrub: (data: Record<string, unknown>) => Record<string, unknown>;
}

/**
 * Resolve the read-side access controls for a type + role. `userId` is only
 * consulted when row-level security is active. `fields` are the type's field
 * rows (for the field-ACL scrub).
 */
export function entryReadAccess(
  typeConfig: unknown,
  fields: FieldRow[],
  role: string | undefined,
  userId: string,
): ReadAccess {
  const rowConditions: SQL[] = [];
  if (ownRowsOnly(typeConfig, role, "read")) {
    rowConditions.push(eq(entries.createdBy, userId));
  }
  return {
    denied: typeAccessDenied(typeConfig, role, "read"),
    rowConditions,
    scrub: (data) => scrubEntryData(fields, data, role),
  };
}
