import { and, or, type SQL } from "drizzle-orm";
import { isFilterGroup, type EntryFilter, type FilterNode, type FilterTree } from "@simitless/core";
import type { PluginRegistry } from "@simitless/plugin-sdk";
import type { FieldRow } from "./validate";
// What an operator MEANS lives in one place, next to the in-memory spelling of
// the same meaning. This file only walks the tree and combines the results;
// `filterOps.ts` explains why the two readers cannot be allowed to drift.
import { leafToSql } from "./filterOps";

export { numericExpr } from "./valueExpr";
export { zoneForField, dayBounds, spanQueryRange, INSTANT_KINDS, DAY_RE } from "./filterOps";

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
    const { condition, error } = leafToSql(filter, fieldsById, registry, requestZone);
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
    const { condition, error } = leafToSql(node, fieldsById, registry, requestZone);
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
