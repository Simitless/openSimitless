import type { FieldConfig, PluginRegistry } from "@simitless/plugin-sdk";
import type { FieldRow } from "./validate";

/**
 * Apply plugin write hooks to an entry payload before validation/storage:
 *  - normalize: rewrite values on every write (sanitize HTML, clamp, trim)
 *  - generateDefault: fill absent values on create (auto identifiers)
 */
export function prepareEntryData(
  fields: FieldRow[],
  data: Record<string, unknown>,
  registry: PluginRegistry,
  { isCreate }: { isCreate: boolean },
): Record<string, unknown> {
  const prepared: Record<string, unknown> = { ...data };
  for (const field of fields) {
    const plugin = registry.getFieldType(field.kind);
    if (!plugin) continue;
    const config = (field.config ?? {}) as FieldConfig;
    let value = prepared[field.id];

    if (value !== undefined && value !== null && plugin.normalize) {
      value = plugin.normalize(value, config);
    }
    if ((value === undefined || value === null) && isCreate && plugin.generateDefault) {
      value = plugin.generateDefault(config);
    }

    if (value === undefined || value === null) delete prepared[field.id];
    else prepared[field.id] = value;
  }

  // Second pass: computed fields see their siblings' final values.
  for (const field of fields) {
    const plugin = registry.getFieldType(field.kind);
    if (!plugin?.compute) continue;
    const computed = plugin.compute(prepared, (field.config ?? {}) as FieldConfig);
    if (computed === undefined || computed === null) delete prepared[field.id];
    else prepared[field.id] = computed;
  }
  return prepared;
}
