import { dataSchema } from "@simitless/core";
import {
  type CalculationConfig,
  formulaOf,
  usesBacklinks,
  usesCrossEntryData,
} from "@simitless/field-calculation";
import type { ComputeContext } from "@simitless/plugin-sdk";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { DataDb } from "../../db/routing";
import { RELATION_KINDS } from "./display";
import { fromStorage, storageKeyOf } from "./storageEncoding";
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

  // Every record reached from here belongs to a DIFFERENT type than the one
  // being written, so it must be decoded with its own type's fields. Using the
  // writing type's list would compile perfectly and map values to the wrong
  // fields — silently. Cached because a page of refs is usually one or two
  // distinct types.
  const fieldsByType = new Map<string, FieldRow[]>();
  const fieldsOfType = async (typeId: string): Promise<FieldRow[]> => {
    let cached = fieldsByType.get(typeId);
    if (!cached) {
      cached = (await db
        .select({
          id: types.id,
          kind: types.kind,
          name: types.name,
          config: types.config,
          storageKey: types.storageKey,
        })
        .from(types)
        .where(and(eq(types.workspaceId, workspaceId), eq(types.parentId, typeId)))) as FieldRow[];
      fieldsByType.set(typeId, cached);
    }
    return cached;
  };

  if (parentId) {
    const [parent] = await db
      .select({ typeId: entries.typeId, data: entries.data })
      .from(entries)
      .where(and(eq(entries.workspaceId, workspaceId), eq(entries.id, parentId)))
      .limit(1);
    if (parent) context.parent = fromStorage(await fieldsOfType(parent.typeId), parent.data);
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
        .select({ id: entries.id, typeId: entries.typeId, data: entries.data })
        .from(entries)
        .where(and(eq(entries.workspaceId, workspaceId), inArray(entries.id, [...wantedIds])));
      const byId = new Map<string, Record<string, unknown>>();
      for (const row of rows) {
        byId.set(row.id, fromStorage(await fieldsOfType(row.typeId), row.data));
      }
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
      // `storageKey` is not optional here: the predicate below reaches into
      // `data`, and without it storageKeyOf falls back to the field id and
      // matches nothing.
      .select({
        id: types.id,
        kind: types.kind,
        parentId: types.parentId,
        storageKey: types.storageKey,
      })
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
        .select({ typeId: entries.typeId, data: entries.data })
        .from(entries)
        .where(
          and(
            eq(entries.workspaceId, workspaceId),
            field.kind === "multiselect"
              ? sql`data->${storageKeyOf(field)} @> ${JSON.stringify([self.entryId])}::jsonb`
              : sql`data->>${storageKeyOf(field)} = ${self.entryId}`,
          ),
        )
        // Deterministic creation order — formulas over backlinks (join, first,
        // …) must not depend on physical row order or id format.
        .orderBy(asc(entries.createdAt), asc(entries.id))
        .limit(200);
      // Each backlinking record belongs to the table that owns the
      // referencing field, not to the table being written.
      backlinks[field.id] = [];
      for (const row of rows) {
        backlinks[field.id]!.push(fromStorage(await fieldsOfType(row.typeId), row.data));
      }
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
