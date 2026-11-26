import { and, eq, inArray, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { dataSchema, idSchema } from "@simitless/core";
import type { PluginRegistry } from "@simitless/plugin-sdk";
import type { DataDb } from "../../db/routing";
import { scrubEntryData, typeAccessDenied } from "./acl";
import { displayValueOf, targetTypeIdOf } from "./display";
import { entryTableFor } from "./entryTable";
import { fromStorage } from "./storageEncoding";
import type { FieldRow } from "./validate";
import {
  type DateBucket,
  dateBucketExpr,
  isNumericField,
  keyLiteral,
  numericExpr,
} from "./valueExpr";
import { storageKeyOf } from "./storageEncoding";
import { resolveScopeZone } from "../requestZone";

/**
 * Server-side aggregation — grouped sums the size of the GROUPS, not the rows.
 *
 * The rollup formulas (`backlinks()` + `sumif`) answer "what do THIS record's
 * relatives sum to", recomputed on write and stored per record. A trial
 * balance is the other question — "what does every account sum to, right now,
 * over fifty thousand lines" — and storing that per record would mean
 * recomputing every balance on every write. It is a query, and this module is
 * that query: one GROUP BY over the type's own table, kind-aware expressions
 * on the JSONB keys, decimal maths in Postgres end to end.
 *
 * Sums travel as the decimal strings Postgres produced (`::text`), for the
 * same reason `childAggregates.ts` compares them that way: money must not
 * pick up binary-float dust between the database and the screen.
 */

export const groupBySchema = z
  .array(
    z.object({
      fieldId: idSchema("type"),
      /** Only meaningful on datetime-shaped fields; refused elsewhere. */
      bucket: z.enum(["day", "month", "year"]).optional(),
    }),
  )
  .min(1)
  .max(3);

export const measuresSchema = z
  .array(
    z.object({
      fieldId: idSchema("type"),
      fn: z.enum(["sum", "avg", "min", "max"]),
    }),
  )
  .max(8);

export type GroupBy = z.infer<typeof groupBySchema>[number];
export type Measure = z.infer<typeof measuresSchema>[number];

/** More groups than any report can show — the response says so instead of lying. */
export const MAX_GROUPS = 1000;

const DATE_KINDS = new Set(["datetime", "date"]);

/**
 * The grouping expression for one field, or an error naming what is wrong.
 * Kind-aware: instants bucket in the reader's zone, numbers group numerically
 * (so 1 and 1.0 are one group), everything else groups on its stored text.
 */
export function groupExprFor(
  field: FieldRow,
  bucket: DateBucket | undefined,
  zone: string,
): { expr: SQL } | { error: string } {
  if (bucket) {
    if (!DATE_KINDS.has(field.kind))
      return { error: `"${field.name}" is not a date field — buckets need one` };
    return { expr: dateBucketExpr(storageKeyOf(field), zone, bucket) };
  }
  if (DATE_KINDS.has(field.kind))
    return { error: `"${field.name}" is a date field — pick a bucket (day, month, year)` };
  if (isNumericField(field)) return { expr: numericExpr(storageKeyOf(field)) };
  return { expr: sql`data->>${keyLiteral(storageKeyOf(field))}` };
}

/** The measure expression for one field, or an error. Numeric kinds only. */
export function measureExprFor(
  field: FieldRow,
  fn: Measure["fn"],
): { expr: SQL } | { error: string } {
  if (!isNumericField(field))
    return { error: `"${field.name}" is not numeric — ${fn} needs a numeric field` };
  const value = numericExpr(storageKeyOf(field));
  const aggregated =
    fn === "sum"
      ? sql`sum(${value})`
      : fn === "avg"
        ? sql`avg(${value})`
        : fn === "min"
          ? sql`min(${value})`
          : sql`max(${value})`;
  // Text on the wire: exact decimals, and one shape whether the group had
  // rows (a number) or only nulls (null).
  return { expr: sql`(${aggregated})::text` };
}

/** The key under which a measure's value travels — stable and self-naming. */
export const measureKey = (measure: Measure): string => `${measure.fieldId}:${measure.fn}`;

const { types } = dataSchema;

/** Single-valued relation kinds — the ones a group key can be resolved for. */
const SINGLE_RELATION_KINDS = new Set(["objectselect", "objectsuggest"]);

export interface GroupRefs {
  /** Target record id → its display label. */
  labels: Record<string, string>;
  /**
   * Target record id → its own parent record in the SAME table, when the
   * target table has exactly one self-referential relation — the
   * chart-of-accounts shape. Absent otherwise, and the pivot then has no
   * hierarchy to roll up.
   */
  parentOf?: Record<string, string | null>;
}

/**
 * Resolve the group keys of relation-kind dimensions: labels for every id
 * that appears (ancestors included, walking a self-relation to the roots),
 * so a report reads "6110 Salaries" and not `rec_01k2…`.
 *
 * Same posture as the list route's `resolve: "refs"`: per-field ACL scrubs
 * the label's ingredients, and a target table the role cannot read at all is
 * simply not resolved — raw ids beat leaked labels.
 */
export async function resolveGroupRefs(
  db: DataDb,
  workspaceId: string,
  registry: PluginRegistry,
  fieldsById: Map<string, FieldRow>,
  groupBy: { fieldId: string }[],
  groups: { key: Record<string, string | null> }[],
  role: string | undefined,
): Promise<Record<string, GroupRefs>> {
  const refs: Record<string, GroupRefs> = {};

  for (const dimension of groupBy) {
    const field = fieldsById.get(dimension.fieldId);
    if (!field || !SINGLE_RELATION_KINDS.has(field.kind)) continue;
    const targetTypeId = targetTypeIdOf(field);
    if (!targetTypeId) continue;

    const [targetType] = await db
      .select({ config: types.config })
      .from(types)
      .where(and(eq(types.workspaceId, workspaceId), eq(types.id, targetTypeId)))
      .limit(1);
    if (!targetType) continue;
    const targetConfig = (targetType.config ?? {}) as Record<string, unknown>;
    if (typeAccessDenied(targetConfig, role, "read")) continue;

    const targetFields = (await db
      .select({
        id: types.id,
        kind: types.kind,
        name: types.name,
        config: types.config,
        storageKey: types.storageKey,
      })
      .from(types)
      .where(
        and(eq(types.workspaceId, workspaceId), eq(types.parentId, targetTypeId)),
      )) as FieldRow[];

    // The chart-of-accounts link: exactly one self-referential relation, or
    // no hierarchy — two would make "the" parent ambiguous, and guessing
    // wrong builds a confidently incorrect report.
    const selfRelations = targetFields.filter(
      (candidate) =>
        SINGLE_RELATION_KINDS.has(candidate.kind) && targetTypeIdOf(candidate) === targetTypeId,
    );
    const parentField = selfRelations.length === 1 ? selfRelations[0] : undefined;

    const labels: Record<string, string> = {};
    const parentOf: Record<string, string | null> = {};
    const table = entryTableFor(targetTypeId);

    let wanted = [
      ...new Set(
        groups
          .map((group) => group.key[dimension.fieldId])
          .filter((value): value is string => typeof value === "string" && value.length > 0),
      ),
    ];
    // Ancestors are loaded breadth-first up the self-relation; the depth cap
    // is a cycle guard, not an expected shape.
    for (let hop = 0; hop < 10 && wanted.length > 0; hop++) {
      const rows = await db
        .select({ id: table.id, data: table.data })
        .from(table)
        .where(and(eq(table.workspaceId, workspaceId), inArray(table.id, wanted.slice(0, 1000))));
      const next = new Set<string>();
      for (const row of rows) {
        const data = scrubEntryData(targetFields, fromStorage(targetFields, row.data), role);
        labels[row.id] = displayValueOf(
          targetFields,
          data,
          registry,
          row.id,
          await resolveScopeZone(workspaceId),
          targetConfig,
        );
        if (parentField) {
          const parent = data[parentField.id];
          const parentId = typeof parent === "string" && parent.length > 0 ? parent : null;
          parentOf[row.id] = parentId;
          if (parentId && !(parentId in labels)) next.add(parentId);
        }
      }
      wanted = [...next];
      if (!parentField) break;
    }

    refs[dimension.fieldId] = parentField ? { labels, parentOf } : { labels };
  }

  return refs;
}
