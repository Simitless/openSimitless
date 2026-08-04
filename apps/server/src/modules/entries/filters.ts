import { and, or, sql, type SQL } from "drizzle-orm";
import { isFilterGroup, type EntryFilter, type FilterNode, type FilterTree } from "@simitless/core";
import { isValidZone, type PluginRegistry, wallToInstant } from "@simitless/plugin-sdk";
import type { FieldRow } from "./validate";
import { storageKeyOf } from "./storageEncoding";
// The one definition of every expression that reaches into `data`. A filter and
// the index built to serve it must parse identically or the index is silently
// never used, so neither side spells these out for itself.
import { keyLiteral, numericExpr, spanPartExpr } from "./valueExpr";

export { numericExpr } from "./valueExpr";

/** Kinds whose stored value is a UTC instant, so a day is a range and not a prefix. */
const INSTANT_KINDS = new Set(["datetime"]);

/** A bare calendar day, as a filter operand: "2026-08-04". */
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * B35 P2 — what a *day* means when the column holds an instant.
 *
 * "Entries on 2026-08-04" is a question about a calendar, and a calendar
 * belongs to somebody. The stored value is a moment; the day someone means is
 * a pair of moments, and which pair depends on where they are. In Sydney the
 * 4th runs from 2026-08-03T14:00Z; in Los Angeles it runs from
 * 2026-08-04T07:00Z. Comparing the operand as text answers neither question —
 * it answers UTC's.
 *
 * The bounds come back as the same fixed-width strings the column stores, so
 * the comparison stays a text range and the expression index still serves it.
 * That is the whole reason `datetime` is stored fixed-width in the first
 * place: a range scan over text is a range scan over time.
 */
function dayBounds(day: string, zone: string): { start: string; end: string } | null {
  const start = wallToInstant(`${day}T00:00`, zone);
  // The exclusive end is the *next* day's midnight, not 23:59 — a value at
  // 23:59:30 is still that day, and an inclusive end would drop it.
  const [year, month, date] = day.split("-").map(Number);
  const nextDay = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, (date ?? 1) + 1));
  const end = wallToInstant(`${nextDay.toISOString().slice(0, 10)}T00:00`, zone);
  if (!start || !end) return null;
  return { start: start.toISOString(), end: end.toISOString() };
}

/**
 * The instant range a span filter is asking about, whatever shape the operand
 * arrived in — a bare day, a stored instant, or two of either.
 *
 * Returns `null` for the operators that need no range (empty/notEmpty, which
 * the generic switch handles), and `"unsupported"` when a comparison operator
 * was given something that is not a date at all. That distinction matters: a
 * span compared against `"urgent"` used to build `data->>key > 'urgent'` and
 * quietly return whatever JSON text sorted above it, which looks like a
 * working filter returning odd rows rather than like the mistake it is.
 */
function spanQueryRange(
  op: string,
  value: unknown,
  zone: string,
): { start: string; end: string } | null | "unsupported" {
  if (op === "empty" || op === "notEmpty" || op === "contains") return null;
  /** A day widens to its own bounds; an instant is a moment, so it is its own. */
  const asRange = (raw: unknown): { start: string; end: string } | null => {
    if (typeof raw !== "string" || raw === "") return null;
    if (DAY_RE.test(raw)) return dayBounds(raw, zone);
    const instant = new Date(raw);
    if (Number.isNaN(instant.getTime())) return null;
    return { start: instant.toISOString(), end: instant.toISOString() };
  };
  if (op === "between") {
    if (!Array.isArray(value) || value.length !== 2) return "unsupported";
    const from = asRange(value[0]);
    const to = asRange(value[1]);
    return from && to ? { start: from.start, end: to.end } : "unsupported";
  }
  return asRange(value) ?? "unsupported";
}

/**
 * The zone a filter on this field is asked in: the field's pin if it has one —
 * a pinned column means that zone for everybody, including in a query — else
 * whatever the request resolved to.
 */
export function zoneForField(field: FieldRow, requestZone: string): string {
  const pinned = (field.config as { zone?: unknown } | null)?.zone;
  return typeof pinned === "string" && isValidZone(pinned) ? pinned : requestZone;
}

/**
 * Translate ONE leaf filter into a SQL condition over the JSONB `data` column
 * (legacy filterTools.js rebuilt mongo selectors; here we build parameterized
 * SQL fragments). Operators are validated against what the field's plugin
 * declares. Returns either a condition or a human-readable error.
 */
function conditionForFilter(
  filter: EntryFilter,
  fieldsById: Map<string, FieldRow>,
  registry: PluginRegistry,
  requestZone: string,
): { condition?: SQL; error?: string } {
  const field = fieldsById.get(filter.fieldId);
  if (!field) return { error: `filter references unknown field ${filter.fieldId}` };

  const plugin = registry.getFieldType(field.kind);
  if (!plugin || !plugin.operators.includes(filter.op as never))
    return { error: `field "${field.name}" does not support operator "${filter.op}"` };

  // The JSONB key, not the field id: values are stored under the field's
  // short storage key. Every SQL path into `data` goes through storageKeyOf so
  // filters, sorts and expression indexes cannot drift apart — two of them
  // disagreeing does not error, it silently returns the wrong rows.
  const key = storageKeyOf(field);
  // The key is inlined, never bound — see `keyLiteral`. A parameterized key
  // costs the expression index the moment Postgres switches to a generic plan.
  const keySql = keyLiteral(key);
  const text = sql`data->>${keySql}`;
  const numeric = numericExpr(key);
  const value = filter.value;
  const isNumber = typeof value === "number";

  // B35 P2 — a day named against an instant column is a range, in the zone the
  // asker is in. Before this, `eq "2026-08-04"` compared a ten-character day
  // against a twenty-four-character instant and matched *nothing*, which it
  // also did before B35 (against "2026-08-04T14:00"); the range operators
  // worked but silently cut the day at UTC midnight.
  if (INSTANT_KINDS.has(field.kind)) {
    const zone = zoneForField(field, requestZone);
    const single = typeof value === "string" && DAY_RE.test(value) ? dayBounds(value, zone) : null;
    if (single) {
      switch (filter.op) {
        case "eq":
          return { condition: sql`(${text} >= ${single.start} AND ${text} < ${single.end})` };
        // NULL propagates and the row drops out, which is what the plain
        // `<>` comparison below already does for an empty cell.
        case "neq":
          return { condition: sql`(${text} < ${single.start} OR ${text} >= ${single.end})` };
        // "after the 4th" means after the whole of it, not after its first
        // instant — otherwise every entry later that same day matches.
        case "gt":
          return { condition: sql`${text} >= ${single.end}` };
        case "gte":
          return { condition: sql`${text} >= ${single.start}` };
        case "lt":
          return { condition: sql`${text} < ${single.start}` };
        case "lte":
          return { condition: sql`${text} < ${single.end}` };
      }
    }
    if (filter.op === "between" && Array.isArray(value) && value.length === 2) {
      const [low, high] = value as [unknown, unknown];
      const from = typeof low === "string" && DAY_RE.test(low) ? dayBounds(low, zone) : null;
      const to = typeof high === "string" && DAY_RE.test(high) ? dayBounds(high, zone) : null;
      // Both ends inclusive of their whole day, which is what someone picking
      // two dates off a calendar means.
      if (from && to) return { condition: sql`(${text} >= ${from.start} AND ${text} < ${to.end})` };
    }
  }

  // B35 P3 — an event span, which is a *period* and not a moment.
  //
  // `startend` declared only empty/notEmpty because `data->>key` is the JSON
  // object's text and comparing that to a date is meaningless. Reaching one
  // level in gives two instants, and the question people actually ask of a
  // period is **overlap**: "what is on next Tuesday" wants the three-day
  // workshop that runs through it, not only the things that begin that
  // morning. Half-open on both sides, so a span ending exactly at midnight
  // belongs to the day it ran in and not to the next one.
  if (field.kind === "startend") {
    const zone = zoneForField(field, requestZone);
    const start = spanPartExpr(key, "start");
    const end = spanPartExpr(key, "end");
    const range = spanQueryRange(filter.op, value, zone);
    if (range === "unsupported") {
      return {
        error: `"${field.name}" is an event span — filter it by a date, or with empty/notEmpty`,
      };
    }
    if (range) {
      const overlaps = sql`(${start} < ${range.end} AND ${end} >= ${range.start})`;
      switch (filter.op) {
        case "eq":
        case "between":
          return { condition: overlaps };
        case "neq":
          return { condition: sql`NOT ${overlaps}` };
        // "after the 4th" is about the whole span having moved past it.
        case "gt":
        case "gte":
          return { condition: sql`${start} >= ${filter.op === "gt" ? range.end : range.start}` };
        // "before the 4th" likewise: the span has to have finished.
        case "lt":
        case "lte":
          return { condition: sql`${end} < ${filter.op === "lt" ? range.start : range.end}` };
      }
    }
  }

  switch (filter.op) {
    case "eq":
      return {
        condition:
          typeof value === "boolean"
            ? sql`(data->${keySql})::boolean = ${value}`
            : isNumber
              ? sql`${numeric} = ${value}`
              : sql`${text} = ${String(value ?? "")}`,
      };
    case "neq":
      return {
        condition: isNumber ? sql`${numeric} <> ${value}` : sql`${text} <> ${String(value ?? "")}`,
      };
    case "contains":
      return { condition: sql`${text} ILIKE ${"%" + String(value ?? "") + "%"}` };
    case "gt":
    case "gte":
    case "lt":
    case "lte": {
      const operator = { gt: ">", gte: ">=", lt: "<", lte: "<=" }[filter.op];
      return {
        condition: isNumber
          ? sql`${numeric} ${sql.raw(operator)} ${value}`
          : sql`${text} ${sql.raw(operator)} ${String(value ?? "")}`,
      };
    }
    case "between": {
      if (!Array.isArray(value) || value.length !== 2)
        return { error: `"between" on "${field.name}" expects [min, max]` };
      const [low, high] = value as [unknown, unknown];
      return {
        condition:
          typeof low === "number" && typeof high === "number"
            ? sql`${numeric} BETWEEN ${low} AND ${high}`
            : sql`${text} BETWEEN ${String(low)} AND ${String(high)}`,
      };
    }
    case "empty":
      return { condition: sql`(NOT (data ? ${keySql}) OR ${text} = '')` };
    case "notEmpty":
      return { condition: sql`(data ? ${keySql} AND ${text} <> '')` };
    default:
      return { error: `unknown operator "${filter.op}"` };
  }
}

/**
 * Translate a flat list of perspective filters into SQL conditions (each
 * combined by the caller with AND/OR). Kept for the flat `filters` query param
 * and the public perspective route.
 */
export function translateFilters(
  fields: FieldRow[],
  filters: EntryFilter[],
  registry: PluginRegistry,
  requestZone = "UTC",
): { conditions: SQL[]; errors: string[] } {
  const conditions: SQL[] = [];
  const errors: string[] = [];
  const fieldsById = new Map(fields.map((field) => [field.id, field]));
  for (const filter of filters) {
    const { condition, error } = conditionForFilter(filter, fieldsById, registry, requestZone);
    if (error) errors.push(error);
    else if (condition) conditions.push(condition);
  }
  return { conditions, errors };
}

/**
 * Translate a NESTED filter tree (legacy dataFilter groups) into a single SQL
 * condition. A group combines its children with all (AND) or any (OR), and
 * groups may nest arbitrarily. Empty groups contribute nothing.
 */
export function translateFilterTree(
  fields: FieldRow[],
  tree: FilterTree,
  registry: PluginRegistry,
  requestZone = "UTC",
): { condition?: SQL; errors: string[] } {
  const errors: string[] = [];
  const fieldsById = new Map(fields.map((field) => [field.id, field]));

  const walk = (node: FilterNode): SQL | undefined => {
    if (isFilterGroup(node)) {
      const childConditions = node.conditions
        .map(walk)
        .filter((condition): condition is SQL => Boolean(condition));
      if (childConditions.length === 0) return undefined;
      return node.match === "any" ? or(...childConditions) : and(...childConditions);
    }
    const { condition, error } = conditionForFilter(node, fieldsById, registry, requestZone);
    if (error) errors.push(error);
    return condition;
  };

  return { condition: walk(tree), errors };
}

/**
 * Every field id a filter names, flat list or nested tree alike.
 *
 * This is the demand signal for an on-demand index (§10 Q1: "indexed on first
 * filter/sort"). It reports what was *asked for* rather than what translated
 * successfully — a filter that failed to translate still tells you the maker
 * cares about that field, and the index is wanted next time it works.
 */
export function filterFieldIds(node: FilterNode | FilterNode[]): string[] {
  const found = new Set<string>();
  const walk = (current: FilterNode): void => {
    if (isFilterGroup(current)) {
      for (const child of current.conditions) walk(child);
      return;
    }
    if (typeof current.fieldId === "string") found.add(current.fieldId);
  };
  for (const entry of Array.isArray(node) ? node : [node]) walk(entry);
  return [...found];
}
