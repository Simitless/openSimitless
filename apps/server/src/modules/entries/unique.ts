import { and, eq, ne, sql } from "drizzle-orm";
import { dataSchema } from "@simitless/core";
import type { dataDbForWorkspace } from "../../db/routing";
import type { FieldError, FieldRow } from "./validate";

const { entries } = dataSchema;

type DataDb = Awaited<ReturnType<typeof dataDbForWorkspace>>["db"];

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
  for (const field of fields) {
    const config = (field.config ?? {}) as { unique?: boolean };
    if (config.unique !== true) continue;
    const value = data[field.id];
    if (value === undefined || value === null || value === "") continue;
    // Only scalar values are meaningfully unique.
    if (typeof value === "object") continue;

    const conditions = [
      eq(entries.workspaceId, workspaceId),
      eq(entries.typeId, typeId),
      // data->>fieldId compared as text covers strings, numbers and booleans.
      sql`${entries.data} ->> ${field.id} = ${String(value)}`,
    ];
    if (excludeEntryId) conditions.push(ne(entries.id, excludeEntryId));

    const [clash] = await db
      .select({ id: entries.id })
      .from(entries)
      .where(and(...conditions))
      .limit(1);
    if (clash) {
      errors.push({ fieldId: field.id, message: `"${field.name}" must be unique — that value already exists` });
    }
  }
  return errors;
}
