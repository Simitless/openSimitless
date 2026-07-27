import type { FieldConfig, PluginRegistry } from "@simitless/plugin-sdk";
import { safePatternTest } from "@simitless/plugin-sdk";
import { OBJECT_KIND } from "@simitless/core";

export interface FieldRow {
  id: string;
  kind: string;
  name: string;
  config: unknown;
  /** M61 short JSONB key for this field's values; see modules/entries/storageKeys.ts. */
  storageKey?: string | null;
}

export interface FieldError {
  fieldId?: string;
  message: string;
}

/** A single condition used by `requiredIf` (legacy conditional constraints). */
export interface Condition {
  fieldId: string;
  op: "eq" | "neq" | "empty" | "notEmpty" | "gt" | "lt" | "contains";
  value?: unknown;
}

function isEmpty(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    value === "" ||
    (Array.isArray(value) && value.length === 0)
  );
}

/** Evaluate one condition against an entry's data (used by requiredIf). */
export function conditionHolds(condition: Condition, data: Record<string, unknown>): boolean {
  const actual = data[condition.fieldId];
  const expected = condition.value;
  switch (condition.op) {
    case "empty":
      return isEmpty(actual);
    case "notEmpty":
      return !isEmpty(actual);
    case "eq":
      return actual === expected;
    case "neq":
      return actual !== expected;
    case "gt":
      return typeof actual === "number" && typeof expected === "number" && actual > expected;
    case "lt":
      return typeof actual === "number" && typeof expected === "number" && actual < expected;
    case "contains":
      return (
        typeof actual === "string" && typeof expected === "string" && actual.includes(expected)
      );
    default:
      return false;
  }
}

/** True when a field's `requiredIf` conditions (AND) all hold — so it's required now. */
function requiredNow(config: FieldConfig, data: Record<string, unknown>): boolean {
  if (config.required === true) return true;
  const conditions = config.requiredIf as Condition[] | undefined;
  if (!Array.isArray(conditions) || conditions.length === 0) return false;
  return conditions.every((condition) => conditionHolds(condition, data));
}

/**
 * Validate an entry's data payload against the fields of its type, using
 * the plugin registry — the platform itself doesn't know what a "text" or
 * "gps" value looks like; the field-type plugins do.
 */
export function validateEntryData(
  fields: FieldRow[],
  data: Record<string, unknown>,
  registry: PluginRegistry,
): FieldError[] {
  const errors: FieldError[] = [];
  const fieldsById = new Map(fields.map((field) => [field.id, field]));

  for (const key of Object.keys(data)) {
    if (!fieldsById.has(key)) {
      errors.push({ fieldId: key, message: "no such field on this type" });
    }
  }

  for (const field of fields) {
    if (field.kind === OBJECT_KIND) continue; // containers hold no direct value
    const config = (field.config ?? {}) as FieldConfig;
    const value = data[field.id];

    if (value === undefined || value === null) {
      if (requiredNow(config, data)) {
        errors.push({ fieldId: field.id, message: `"${field.name}" is required` });
      }
      continue;
    }

    const plugin = registry.getFieldType(field.kind);
    if (!plugin) {
      errors.push({ fieldId: field.id, message: `unknown field kind "${field.kind}"` });
      continue;
    }

    const result = plugin.validate(value, config);
    if (!result.ok) {
      errors.push({ fieldId: field.id, message: `"${field.name}": ${result.message}` });
      continue;
    }

    // Regex/pattern constraint (legacy "basic filter" validation). Evaluated
    // through the ReDoS-safe wrapper: the pattern runs on every write incl. the
    // unauthenticated guest path, so a catastrophic pattern must not hang the
    // event loop.
    const pattern = config.pattern as string | undefined;
    if (typeof pattern === "string" && pattern !== "" && typeof value === "string") {
      if (!safePatternTest(pattern, value)) {
        errors.push({
          fieldId: field.id,
          message: `"${field.name}" does not match the required format`,
        });
      }
    }
  }

  return errors;
}
