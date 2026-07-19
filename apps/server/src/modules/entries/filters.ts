import { sql, type SQL } from "drizzle-orm";
import type { PluginRegistry } from "@simitless/plugin-sdk";
import type { EntryFilter } from "@simitless/core";
import type { FieldRow } from "./validate";

/**
 * Translate perspective filters into SQL conditions over the JSONB `data`
 * column (legacy filterTools.js rebuilt mongo selectors; here we build
 * parameterized SQL fragments). Operators are validated against what the
 * field's plugin declares.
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
    const field = fieldsById.get(filter.fieldId);
    if (!field) {
      errors.push(`filter references unknown field ${filter.fieldId}`);
      continue;
    }
    const plugin = registry.getFieldType(field.kind);
    if (!plugin || !plugin.operators.includes(filter.op as never)) {
      errors.push(`field "${field.name}" does not support operator "${filter.op}"`);
      continue;
    }

    const key = filter.fieldId;
    const text = sql`data->>${key}`;
    const numeric = sql`(data->>${key})::numeric`;
    const value = filter.value;
    const isNumber = typeof value === "number";

    switch (filter.op) {
      case "eq":
        conditions.push(
          typeof value === "boolean"
            ? sql`(data->${key})::boolean = ${value}`
            : isNumber
              ? sql`${numeric} = ${value}`
              : sql`${text} = ${String(value ?? "")}`,
        );
        break;
      case "neq":
        conditions.push(
          isNumber ? sql`${numeric} <> ${value}` : sql`${text} <> ${String(value ?? "")}`,
        );
        break;
      case "contains":
        conditions.push(sql`${text} ILIKE ${"%" + String(value ?? "") + "%"}`);
        break;
      case "gt":
      case "gte":
      case "lt":
      case "lte": {
        const operator = { gt: ">", gte: ">=", lt: "<", lte: "<=" }[filter.op];
        // ISO date/time strings compare correctly as text.
        conditions.push(
          isNumber
            ? sql`${numeric} ${sql.raw(operator)} ${value}`
            : sql`${text} ${sql.raw(operator)} ${String(value ?? "")}`,
        );
        break;
      }
      case "between": {
        if (!Array.isArray(value) || value.length !== 2) {
          errors.push(`"between" on "${field.name}" expects [min, max]`);
          break;
        }
        const [low, high] = value as [unknown, unknown];
        conditions.push(
          typeof low === "number" && typeof high === "number"
            ? sql`${numeric} BETWEEN ${low} AND ${high}`
            : sql`${text} BETWEEN ${String(low)} AND ${String(high)}`,
        );
        break;
      }
      case "empty":
        conditions.push(sql`(NOT (data ? ${key}) OR ${text} = '')`);
        break;
      case "notEmpty":
        conditions.push(sql`(data ? ${key} AND ${text} <> '')`);
        break;
      default:
        errors.push(`unknown operator "${filter.op}"`);
    }
  }

  return { conditions, errors };
}
