import { and, eq, inArray } from "drizzle-orm";
import { dataSchema } from "@simitless/core";
import type { ComputeContext } from "@simitless/plugin-sdk";
import type { DataDb } from "../../db/routing";
import { RELATION_KINDS } from "./display";
import type { FieldRow } from "./validate";

const { entries } = dataSchema;

/**
 * Resolve the cross-entry data a computed field may need: the parent
 * record's data (for `parent(...)`) and each relation field's referenced
 * record(s) (for `ref(...)` / `refs(...)`). Only loaded when at least one
 * calculation field on the type uses cross-entry functions, so ordinary
 * writes stay a single round-trip.
 */
export async function resolveComputeContext(
  db: DataDb,
  workspaceId: string,
  fields: FieldRow[],
  data: Record<string, unknown>,
  parentId: string | null,
): Promise<ComputeContext> {
  const context: ComputeContext = {};

  if (parentId) {
    const [parent] = await db
      .select({ data: entries.data })
      .from(entries)
      .where(and(eq(entries.workspaceId, workspaceId), eq(entries.id, parentId)))
      .limit(1);
    if (parent) context.parent = parent.data as Record<string, unknown>;
  }

  const relationFields = fields.filter((field) => RELATION_KINDS.has(field.kind));
  if (relationFields.length > 0) {
    const wantedIds = new Set<string>();
    for (const field of relationFields) {
      const value = data[field.id];
      for (const id of Array.isArray(value) ? value : [value]) {
        if (typeof id === "string") wantedIds.add(id);
      }
    }
    if (wantedIds.size > 0) {
      const rows = await db
        .select({ id: entries.id, data: entries.data })
        .from(entries)
        .where(and(eq(entries.workspaceId, workspaceId), inArray(entries.id, [...wantedIds])));
      const byId = new Map(rows.map((row) => [row.id, row.data as Record<string, unknown>]));
      const refs: NonNullable<ComputeContext["refs"]> = {};
      for (const field of relationFields) {
        const value = data[field.id];
        if (Array.isArray(value)) {
          refs[field.id] = value
            .filter((id): id is string => typeof id === "string")
            .map((id) => byId.get(id))
            .filter((record): record is Record<string, unknown> => record !== undefined);
        } else if (typeof value === "string") {
          const record = byId.get(value);
          if (record) refs[field.id] = record;
        }
      }
      context.refs = refs;
    }
  }

  return context;
}

/** Does any calculation field on this type use cross-entry functions? */
export function needsComputeContext(fields: FieldRow[]): boolean {
  return fields.some(
    (field) =>
      field.kind === "calculation" &&
      typeof (field.config as { formula?: unknown } | null)?.formula === "string" &&
      /\b(parent|refs?)\s*\(/.test((field.config as { formula: string }).formula),
  );
}
