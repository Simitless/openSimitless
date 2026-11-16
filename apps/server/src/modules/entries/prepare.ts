import {
  type ComputeContext,
  type ComputePhase,
  type FieldConfig,
  type PluginRegistry,
  resolveDefault,
} from "@simitless/plugin-sdk";
import type { FieldRow } from "./validate";

/**
 * Apply plugin write hooks to an entry payload before validation/storage:
 *  - normalize: rewrite values on every write (sanitize HTML, clamp, trim)
 *  - generateDefault: fill absent values on create (auto identifiers)
 *  - compute: derive computed fields from the whole entry (+ optional
 *    cross-entry context: parent record and referenced records)
 *
 * `phase` tells computed fields WHY this write is happening, so a field can
 * opt out (calculation modes: compute-on-create-only, compute-on-request-only).
 * It defaults from `isCreate`; only the explicit recalculation endpoint passes
 * "recalculate".
 *
 * `actorId` is who is making the record, for a field whose default is
 * "whoever creates this" (B89). Only the paths with a signed-in person behind
 * them pass it; on the rest that default comes to nothing and the field is
 * left empty. "Today" is UTC's here: a create that reaches this point without
 * the field came from something with no calendar of its own to ask. The form
 * resolves both before it gets this far (apps/web/src/fieldText.ts).
 */
export function prepareEntryData(
  fields: FieldRow[],
  data: Record<string, unknown>,
  registry: PluginRegistry,
  {
    isCreate,
    computeContext,
    phase,
    actorId,
    now,
  }: {
    isCreate: boolean;
    computeContext?: ComputeContext;
    phase?: ComputePhase;
    actorId?: string | null;
    now?: Date;
  },
): Record<string, unknown> {
  const computePhase: ComputePhase = phase ?? (isCreate ? "create" : "write");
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
      value = resolveDefault(field.kind, config.defaultValue, {
        now: now ?? new Date(),
        zone: "UTC",
        userId: actorId,
      }) as typeof value;
      if (value !== undefined && value !== null && plugin.normalize) {
        value = plugin.normalize(value, config);
      }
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
    const config = (field.config ?? {}) as FieldConfig;
    // A field that opts out of this phase keeps whatever value the first pass
    // left in place — for an init-once field on an update, that is the stored
    // (possibly hand-corrected) value, which is the whole point of the mode.
    if (plugin.shouldCompute && !plugin.shouldCompute(config, computePhase)) continue;
    const computed = plugin.compute(prepared, config, computeContext);
    if (computed === undefined || computed === null) delete prepared[field.id];
    else prepared[field.id] = computed;
  }
  return prepared;
}
