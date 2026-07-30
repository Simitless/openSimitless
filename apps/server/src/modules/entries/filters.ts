import { and, or, sql, type SQL } from "drizzle-orm";
import { isFilterGroup, type EntryFilter, type FilterNode, type FilterTree } from "@simitless/core";
import type { PluginRegistry } from "@simitless/plugin-sdk";
import type { FieldRow } from "./validate";
import { storageKeyOf } from "./storageEncoding";
// The one definition of every expression that reaches into `data`. A filter and
// the index built to serve it must parse identically or the index is silently
// never used, so neither side spells these out for itself.
import { keyLiteral, numericExpr } from "./valueExpr";

export { numericExpr } from "./valueExpr";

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
): { conditions: SQL[]; errors: string[] } {
  const conditions: SQL[] = [];
  const errors: string[] = [];
  const fieldsById = new Map(fields.map((field) => [field.id, field]));
  for (const filter of filters) {
    const { condition, error } = conditionForFilter(filter, fieldsById, registry);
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
    const { condition, error } = conditionForFilter(node, fieldsById, registry);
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
