import {
  type ComputeContext,
  type ComputePhase,
  type FieldConfig,
  isValidZone,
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
 * left empty. The form resolves both before it gets this far
 * (apps/web/src/fieldText.ts).
 *
 * `zone` is whose calendar "today" is read in (B107), and a create has to
 * say: `resolveRequestZone` where a request is behind it, `resolveScopeZone`
 * where nothing is. It was UTC for everybody, written here as a constant,
 * on the reasoning that a create arriving without the field "came from
 * something with no calendar of its own to ask". The workspace has one. A
 * workflow that files a record at eight in the evening in Montréal was
 * dating it tomorrow.
 *
 * Required on a create by the type, not defaulted: a default would be UTC,
 * and the caller that forgot would be wrong by a day for a few hours of each
 * one, in a way no test of its own would notice.
 */
export type PrepareOptions = {
  computeContext?: ComputeContext;
  phase?: ComputePhase;
  actorId?: string | null;
  now?: Date;
  /**
   * Whose calendar "today" is read in (B107), and, since #391, the zone a
   * wall clock with no zone of its own was written in (B110's second rule,
   * handed to `normalize`). Required on an update too, now: a PATCH with
   * `14:00` in it means somebody's 14:00 as much as a create does.
   */
  zone: string;
  /**
   * The zone a computed field reads dates in: `resolveScopeZone`, on every
   * path (#397). Not `zone`: that is the writer's, and a formula's answer is
   * stored, so `day({When})` would otherwise depend on who saved the record
   * last. Separate and required, rather than derived here, so each caller
   * says it and none can quietly hand over the writer's.
   */
  workspaceZone: string;
  isCreate: boolean;
};

/**
 * The pinned date & time fields of a table, `{ fieldId: zone }`, for a
 * formula to read each in its pin (#472). A pin the runtime does not know is
 * left out, so the field reads in the workspace's zone, as it renders.
 */
export function pinsOf(fields: FieldRow[]): Record<string, string> {
  const pins: Record<string, string> = {};
  for (const field of fields) {
    const zone = (field.config as { zone?: unknown } | null)?.zone;
    if (field.kind === "datetime" && typeof zone === "string" && isValidZone(zone))
      pins[field.id] = zone;
  }
  return pins;
}

export function prepareEntryData(
  fields: FieldRow[],
  data: Record<string, unknown>,
  registry: PluginRegistry,
  { isCreate, computeContext, phase, actorId, now, zone, workspaceZone }: PrepareOptions,
): Record<string, unknown> {
  const computePhase: ComputePhase = phase ?? (isCreate ? "create" : "write");
  const prepared: Record<string, unknown> = { ...data };
  for (const field of fields) {
    const plugin = registry.getFieldType(field.kind);
    if (!plugin) continue;
    const config = (field.config ?? {}) as FieldConfig;
    let value = prepared[field.id];

    if (value !== undefined && value !== null && plugin.normalize) {
      value = plugin.normalize(value, config, { zone });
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
        zone,
        userId: actorId,
      }) as typeof value;
      if (value !== undefined && value !== null && plugin.normalize) {
        value = plugin.normalize(value, config, { zone });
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
    const computed = plugin.compute(prepared, config, {
      ...computeContext,
      zone: workspaceZone,
      pins: pinsOf(fields),
    });
    if (computed === undefined || computed === null) delete prepared[field.id];
    else prepared[field.id] = computed;
  }
  return prepared;
}
