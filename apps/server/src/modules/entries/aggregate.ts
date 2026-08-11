import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { idSchema } from "@simitless/core";
import type { FieldRow } from "./validate";
import {
  type DateBucket,
  dateBucketExpr,
  isNumericField,
  keyLiteral,
  numericExpr,
} from "./valueExpr";
import { storageKeyOf } from "./storageEncoding";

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
