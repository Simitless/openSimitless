import { and, eq, ne, sql } from "drizzle-orm";
import type { dataDbForWorkspace } from "../../db/routing";
import { entryTableFor } from "./entryTable";
import { storageKeyOf } from "./storageEncoding";
import { keyLiteral } from "./valueExpr";
import type { FieldError, FieldRow } from "./validate";

type DataDb = Awaited<ReturnType<typeof dataDbForWorkspace>>["db"];
/** The transaction handle passed to a `db.transaction(async (tx) => …)` callback. */
export type DataTx = Parameters<Parameters<DataDb["transaction"]>[0]>[0];

/** The unique fields of a type that carry a scalar value in this payload. */
function scalarUniqueFields(
  fields: FieldRow[],
  data: Record<string, unknown>,
): { field: FieldRow; value: string }[] {
  const out: { field: FieldRow; value: string }[] = [];
  for (const field of fields) {
    if (((field.config ?? {}) as { unique?: boolean }).unique !== true) continue;
    const value = data[field.id];
    if (value === undefined || value === null || value === "" || typeof value === "object")
      continue;
    out.push({ field, value: String(value) });
  }
  return out;
}

/**
 * Enforce field-level `unique` constraints (legacy "unique values" setting):
 * a value may not repeat across other entries of the same type. Only scalar
 * values are checked; empty values are always allowed. Runs after the pure
 * validation so it only queries when the payload is otherwise valid.
 */
export async function uniqueConstraintErrors(
  db: DataDb,
  workspaceId: string,
  typeId: string,
  fields: FieldRow[],
  data: Record<string, unknown>,
  excludeEntryId?: string,
): Promise<FieldError[]> {
  const errors: FieldError[] = [];
  // Uniqueness is *within a type*, which is now within a table — the whole
  // check is one table's business, and DESIGN-STORAGE.md §7 notes this is the
  // one site table-per-type makes simpler rather than harder (a real unique
  // index becomes possible here, though issuing one is step 6's job).
  const table = entryTableFor(typeId);
  for (const { field, value } of scalarUniqueFields(fields, data)) {
    const conditions = [
      eq(table.workspaceId, workspaceId),
      // The stored key, not the field id — this has to name the same JSONB key
      // the writers use, or a duplicate simply is not found.
      sql`${table.data} ->> ${keyLiteral(storageKeyOf(field))} = ${value}`,
    ];
    if (excludeEntryId) conditions.push(ne(table.id, excludeEntryId));

    const [clash] = await db
      .select({ id: table.id })
      .from(table)
      .where(and(...conditions))
      .limit(1);
    if (clash) {
      errors.push({
        fieldId: field.id,
        message: `"${field.name}" must be unique — that value already exists`,
      });
    }
  }
  return errors;
}

/**
 * Atomic unique enforcement for a create/update. MUST run inside a
 * `db.transaction` whose insert/update follows in the same `tx`. For each
 * unique field it takes a transaction-scoped advisory lock keyed on
 * (typeId, fieldId, value) BEFORE the existence check, so two concurrent
 * transactions writing the same value serialise: the second blocks until the
 * first commits, then its check sees the committed row and reports the clash.
 * This closes the check-then-insert race the plain `uniqueConstraintErrors`
 * has (a static DB unique index isn't possible on a dynamic JSONB key).
 */
export async function enforceUniqueInTx(
  tx: DataTx,
  workspaceId: string,
  typeId: string,
  fields: FieldRow[],
  data: Record<string, unknown>,
  excludeEntryId?: string,
): Promise<FieldError[]> {
  const errors: FieldError[] = [];
  const table = entryTableFor(typeId);
  for (const { field, value } of scalarUniqueFields(fields, data)) {
    // Serialise concurrent writers of this (type, field, value).
    const lockKey = `uniq:${typeId}:${field.id}:${value}`;
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`);

    const conditions = [
      eq(table.workspaceId, workspaceId),
      sql`${table.data} ->> ${keyLiteral(storageKeyOf(field))} = ${value}`,
    ];
    if (excludeEntryId) conditions.push(ne(table.id, excludeEntryId));

    const [clash] = await tx
      .select({ id: table.id })
      .from(table)
      .where(and(...conditions))
      .limit(1);
    if (clash) {
      errors.push({
        fieldId: field.id,
        message: `"${field.name}" must be unique — that value already exists`,
      });
    }
  }
  return errors;
}
