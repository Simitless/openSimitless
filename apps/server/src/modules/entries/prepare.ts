import type { ComputeContext, FieldConfig, PluginRegistry } from "@simitless/plugin-sdk";
import type { FieldRow } from "./validate";

/**
 * Apply plugin write hooks to an entry payload before validation/storage:
 *  - normalize: rewrite values on every write (sanitize HTML, clamp, trim)
 *  - generateDefault: fill absent values on create (auto identifiers)
 *  - compute: derive computed fields from the whole entry (+ optional
 *    cross-entry context: parent record and referenced records)
 */
export function prepareEntryData(
  fields: FieldRow[],
  data: Record<string, unknown>,
  registry: PluginRegistry,
  { isCreate, computeContext }: { isCreate: boolean; computeContext?: ComputeContext },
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
    // A configured default value (legacy field default) fills absent values on
    // create, ahead of any plugin-generated default (e.g. auto identifiers).
    if (
      (value === undefined || value === null) &&
      isCreate &&
      config.defaultValue !== undefined &&
      config.defaultValue !== null
    ) {
      value = config.defaultValue;
      if (plugin.normalize) value = plugin.normalize(value, config);
    }
    if ((value === undefined || value === null) && isCreate && plugin.generateDefault) {
      value = plugin.generateDefault(config);
    }

    if (value === undefined || value === null) delete prepared[field.id];
    else prepared[field.id] = value;
  }

  // Second pass: computed fields see their siblings' final values (and the
  // resolved cross-entry context, when the host provided one).
  for (const field of fields) {
    const plugin = registry.getFieldType(field.kind);
    if (!plugin?.compute) continue;
    const computed = plugin.compute(prepared, (field.config ?? {}) as FieldConfig, computeContext);
    if (computed === undefined || computed === null) delete prepared[field.id];
    else prepared[field.id] = computed;
  }
  return prepared;
}
