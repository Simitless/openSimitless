import type { FieldConfig, PluginRegistry } from "@simitless/plugin-sdk";
import { OBJECT_KIND } from "@simitless/core";

export interface FieldRow {
  id: string;
  kind: string;
  name: string;
  config: unknown;
}

export interface FieldError {
  fieldId?: string;
  message: string;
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
      if (config.required) {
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
    }
  }

  return errors;
}
