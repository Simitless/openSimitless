import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { dataSchema } from "@simitless/core";
import type { ComputeContext } from "@simitless/plugin-sdk";
import {
  formulaOf,
  usesBacklinks,
  usesCrossEntryData,
  type CalculationConfig,
} from "@simitless/field-calculation";
import type { DataDb } from "../../db/routing";
import { RELATION_KINDS } from "./display";
import type { FieldRow } from "./validate";

const { entries, types } = dataSchema;

/** Identity of the entry being written, for reverse-reference resolution. */
export interface ComputeSelf {
  entryId: string;
  typeId: string;
  appId: string;
}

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
  /** Set on updates/recomputes; creates have no id yet so backlinks are empty. */
  self?: ComputeSelf,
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

  // backlinks("relFieldId", …): records elsewhere referencing this entry.
  if (self && usesBacklinksAnywhere(fields)) {
    const referencingFields = await db
      .select({ id: types.id, kind: types.kind })
      .from(types)
      .where(
        and(
          eq(types.workspaceId, workspaceId),
          eq(types.appId, self.appId),
          inArray(types.kind, [...RELATION_KINDS]),
          sql`config->>'targetTypeId' = ${self.typeId}`,
        ),
      );
    const backlinks: NonNullable<ComputeContext["backlinks"]> = {};
    for (const field of referencingFields) {
      const rows = await db
        .select({ data: entries.data })
        .from(entries)
        .where(
          and(
            eq(entries.workspaceId, workspaceId),
            field.kind === "multiselect"
              ? sql`data->${field.id} @> ${JSON.stringify([self.entryId])}::jsonb`
              : sql`data->>${field.id} = ${self.entryId}`,
          ),
        )
        // Deterministic creation order — formulas over backlinks (join, first,
        // …) must not depend on physical row order or id format.
        .orderBy(asc(entries.createdAt), asc(entries.id))
        .limit(200);
      backlinks[field.id] = rows.map((row) => row.data as Record<string, unknown>);
    }
    context.backlinks = backlinks;
  }

  return context;
}

/**
 * A calculation field's formula, whichever way it is stored.
 *
 * These two checks decide whether the host does the extra queries to resolve
 * the parent record and the reverse references. They used to regex the formula
 * TEXT, which stopped being sufficient once a formula could be stored as a JSON
 * tree: a graphically-built `backlinks()` would not match, the context would
 * not be resolved, and the formula would quietly evaluate to an empty list
 * instead of erroring. The plugin walks the tree for both spellings.
 */
function calculationFormula(field: FieldRow) {
  if (field.kind !== "calculation") return null;
  return formulaOf(field.config as CalculationConfig | null);
}

/** Does any calculation field on this type use cross-entry functions? */
export function needsComputeContext(fields: FieldRow[]): boolean {
  return fields.some((field) => {
    const formula = calculationFormula(field);
    return formula !== null && usesCrossEntryData(formula);
  });
}

function usesBacklinksAnywhere(fields: FieldRow[]): boolean {
  return fields.some((field) => {
    const formula = calculationFormula(field);
    return formula !== null && usesBacklinks(formula);
  });
}
