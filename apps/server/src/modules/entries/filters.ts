import { and, or, sql, type SQL } from "drizzle-orm";
import { isFilterGroup, type EntryFilter, type FilterNode, type FilterTree } from "@simitless/core";
import type { PluginRegistry } from "@simitless/plugin-sdk";
import type { FieldRow } from "./validate";
import { storageKeyOf } from "./storageEncoding";

/**
 * The numeric reading of a JSONB field, or NULL when the stored text is not a
 * number.
 *
 * A bare `(data->>'x')::numeric` throws `invalid input syntax for type numeric`
 * the moment *any* row in the scanned set holds a non-numeric string — an
 * empty string is enough — and that error surfaces as a 500 on an ordinary
 * filter request. The sort path already guards this (see routes/entries.ts);
 * filters did not, and they are the easier one to reach: whether a comparison
 * is numeric is decided by the JSON type of the submitted *value*, not by the
 * field's kind, so filtering a text field with `{"value": 2024}` casts that
 * whole column to numeric.
 *
 * Non-numeric rows become NULL, so they simply fail the comparison instead of
 * failing the request. Deliberately identical to the sort expression: one
 * expression index can then serve both (ROADMAP item 14).
 */
export function numericExpr(key: string): SQL {
  return sql`CASE WHEN (data->>${key}) ~ '^-?[0-9]*\.?[0-9]+([eE][+-]?[0-9]+)?$' THEN (data->>${key})::numeric ELSE NULL END`;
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
  const text = sql`data->>${key}`;
  const numeric = numericExpr(key);
  const value = filter.value;
  const isNumber = typeof value === "number";

  switch (filter.op) {
    case "eq":
      return {
        condition:
          typeof value === "boolean"
            ? sql`(data->${key})::boolean = ${value}`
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
      return { condition: sql`(NOT (data ? ${key}) OR ${text} = '')` };
    case "notEmpty":
      return { condition: sql`(data ? ${key} AND ${text} <> '')` };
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
