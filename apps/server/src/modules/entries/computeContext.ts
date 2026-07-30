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
import { RELATION_KINDS, targetTypeIdOf } from "./display";
import { entryTableFor } from "./entryTable";
import { fromStorage, storageKeyOf } from "./storageEncoding";
import { keyLiteral } from "./valueExpr";
import type { FieldRow } from "./validate";

const { types } = dataSchema;

/** Identity of the entry being written, for reverse-reference resolution. */
export interface ComputeSelf {
  entryId: string;
  appId: string;
}

/**
 * Resolve the cross-entry data a computed field may need: the parent
 * record's data (for `parent(...)`) and each relation field's referenced
 * record(s) (for `ref(...)` / `refs(...)`). Only loaded when at least one
 * calculation field on the type uses cross-entry functions, so ordinary
 * writes stay a single round-trip.
 *
 * ## Every id here arrives with a table beside it
 *
 * This function looked like the hard case for table-per-type — three lookups
 * by bare entry id, on the path of every write — and DESIGN-STORAGE.md §9b
 * records why it was not: the schema already knows each answer.
 *
 * - **Parent.** A record's parent belongs to *its own type's parent type*,
 *   which is one `types.parentId` away. Nothing per-record is needed.
 * - **Relation targets.** Every relation field declares `config.targetTypeId`,
 *   so grouping the wanted ids by field rather than pooling them into one set
 *   gives one query per distinct target table — bounded by the type's relation
 *   fields, not by the workspace's tables.
 * - **Backlinks.** The loop already iterates the *referencing fields*, and each
 *   names its owning table in `parentId`. This got faster, not slower.
 */
export async function resolveComputeContext(
  db: DataDb,
  workspaceId: string,
  /** The type being written — every table below hangs off it. */
  typeId: string,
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
  const fieldsOfType = async (ofTypeId: string): Promise<FieldRow[]> => {
    let cached = fieldsByType.get(ofTypeId);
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
        .where(
          and(eq(types.workspaceId, workspaceId), eq(types.parentId, ofTypeId)),
        )) as FieldRow[];
      fieldsByType.set(ofTypeId, cached);
    }
    return cached;
  };

  if (parentId) {
    // The parent's table comes from the schema, not from the row: a nested
    // table's `types.parentId` IS the type its parent records belong to.
    const [ownType] = await db
      .select({ parentId: types.parentId })
      .from(types)
      .where(and(eq(types.workspaceId, workspaceId), eq(types.id, typeId)))
      .limit(1);
    const parentTypeId = ownType?.parentId ?? null;
    if (parentTypeId) {
      const parentTable = entryTableFor(parentTypeId);
      const [parent] = await db
        .select({ data: parentTable.data })
        .from(parentTable)
        .where(and(eq(parentTable.workspaceId, workspaceId), eq(parentTable.id, parentId)))
        .limit(1);
      if (parent) context.parent = fromStorage(await fieldsOfType(parentTypeId), parent.data);
    }
  }

  const relationFields = fields.filter((field) => RELATION_KINDS.has(field.kind));
  if (relationFields.length > 0) {
    // Grouped by target table, not pooled: each group is a query against one
    // table, and each row is decoded with that table's fields.
    const wantedByType = new Map<string, Set<string>>();
    for (const field of relationFields) {
      const targetTypeId = targetTypeIdOf(field);
      if (!targetTypeId) continue;
      const value = data[field.id];
      for (const id of Array.isArray(value) ? value : [value]) {
        if (typeof id !== "string") continue;
        let group = wantedByType.get(targetTypeId);
        if (!group) {
          group = new Set();
          wantedByType.set(targetTypeId, group);
        }
        group.add(id);
      }
    }
    if (wantedByType.size > 0) {
      const byId = new Map<string, Record<string, unknown>>();
      for (const [targetTypeId, ids] of wantedByType) {
        const table = entryTableFor(targetTypeId);
        const rows = await db
          .select({ id: table.id, data: table.data })
          .from(table)
          .where(and(eq(table.workspaceId, workspaceId), inArray(table.id, [...ids])));
        const targetFields = await fieldsOfType(targetTypeId);
        for (const row of rows) byId.set(row.id, fromStorage(targetFields, row.data));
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
      // matches nothing. `parentId` is not optional either — it names the
      // table the referencing records live in.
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
          sql`config->>'targetTypeId' = ${typeId}`,
        ),
      );
    const backlinks: NonNullable<ComputeContext["backlinks"]> = {};
    for (const field of referencingFields) {
      if (!field.parentId) continue;
      // Each backlinking record belongs to the table that owns the referencing
      // field, not to the table being written — which is also the only table
      // this query has to read.
      const sourceTable = entryTableFor(field.parentId);
      const rows = await db
        .select({ data: sourceTable.data })
        .from(sourceTable)
        .where(
          and(
            eq(sourceTable.workspaceId, workspaceId),
            field.kind === "multiselect"
              ? sql`data->${keyLiteral(storageKeyOf(field))} @> ${JSON.stringify([self.entryId])}::jsonb`
              : sql`data->>${keyLiteral(storageKeyOf(field))} = ${self.entryId}`,
          ),
        )
        // Deterministic creation order — formulas over backlinks (join, first,
        // …) must not depend on physical row order or id format.
        .orderBy(asc(sourceTable.createdAt), asc(sourceTable.id))
        .limit(200);
      const sourceFields = await fieldsOfType(field.parentId);
      backlinks[field.id] = rows.map((row) => fromStorage(sourceFields, row.data));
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
