import type { FieldConfig, FieldValue, PluginRegistry } from "@simitless/plugin-sdk";

/**
 * M59 field-kind conversion (legacy data/dataMigration): change a field's
 * kind and convert every stored value along with it.
 *
 * No N×N converter table: the conversion rides hooks every plugin already
 * has. Keep the value if the target validates it as-is (number→slider,
 * text→textblock); otherwise round-trip through text — the source's
 * `toText` then the target's `deserialize` — and keep the result only if it
 * validates. Anything else is dropped and counted as lossy, which is the
 * honest outcome (legacy flagged the same conversions "lossy").
 */

/** Kinds excluded from conversion (either side): values that aren't plain
 * data — computed, provenance-carrying, file handles, or id references. */
export const UNCONVERTIBLE_KINDS = new Set([
  "calculation",
  "enrichment",
  "file",
  "image",
  "audio",
  "video",
  "objectselect",
  "objectsuggest",
  "multiselect",
  "userselect",
  "userstags",
]);

/**
 * Kinds that validate against a configured `options` list. Converting INTO
 * one of these seeds the list from the data (distinct values, capped) —
 * otherwise the fresh target config would have no options and every value
 * would drop. Multi-valued kinds store arrays whose parser splits on
 * commas, so their options are the individual items.
 */
export const OPTION_SEEDED_KINDS: Record<string, { multi: boolean }> = {
  dropdownselect: { multi: false },
  valueselect: { multi: false },
  buttonselect: { multi: false },
  carouselselect: { multi: false },
  namedselect: { multi: false },
  indexselect: { multi: false },
  multinamedselect: { multi: true },
  categoriestags: { multi: true },
};

export const MAX_SEEDED_OPTIONS = 100;

/** Fold one value's option items into the seed set (respecting the cap). */
export function collectOptionItems(
  seed: Set<string>,
  registry: PluginRegistry,
  sourceKind: string,
  sourceConfig: FieldConfig,
  value: unknown,
  multi: boolean,
): void {
  if (value === undefined || value === null) return;
  const text = registry.getFieldType(sourceKind)?.toText?.(value as FieldValue, sourceConfig) ?? "";
  const items = multi ? text.split(/[,;]/) : [text];
  for (const item of items) {
    const trimmed = item.trim();
    if (trimmed !== "" && seed.size < MAX_SEEDED_OPTIONS) seed.add(trimmed);
  }
}

export interface ConvertOutcome {
  /** Converted value, or null when the value cannot survive the conversion. */
  value: FieldValue | null;
  /** True when the original value was non-empty but had to be dropped. */
  lossy: boolean;
}

export function convertValue(
  registry: PluginRegistry,
  sourceKind: string,
  sourceConfig: FieldConfig,
  targetKind: string,
  targetConfig: FieldConfig,
  value: unknown,
): ConvertOutcome {
  if (value === undefined || value === null) return { value: null, lossy: false };
  const source = registry.getFieldType(sourceKind);
  const target = registry.getFieldType(targetKind);
  if (!source || !target) return { value: null, lossy: true };

  // 1. The target accepts the stored value as-is (same storage shape).
  if (target.validate(value as FieldValue, targetConfig).ok) {
    return { value: value as FieldValue, lossy: false };
  }

  // 2. Text round-trip: source's human text, target's parser.
  const text = source.toText?.(value as FieldValue, sourceConfig) ?? "";
  if (text.trim() === "") return { value: null, lossy: true };
  if (target.deserialize) {
    const parsed = target.deserialize(text, targetConfig);
    if (
      parsed !== null &&
      parsed !== undefined &&
      target.validate(parsed, targetConfig).ok
    ) {
      return { value: parsed, lossy: false };
    }
  } else if (target.validate(text, targetConfig).ok) {
    // No parser, but the target accepts the text form (text-family kinds).
    return { value: text, lossy: false };
  }
  return { value: null, lossy: true };
}

export interface ConversionStats {
  /** Rows that carry a value in this field. */
  withValue: number;
  /** Values that survived (possibly reshaped). */
  converted: number;
  /** Non-empty values that had to be dropped. */
  dropped: number;
  /** Up to `sampleLimit` before/after pairs for the dry-run preview. */
  samples: { before: unknown; after: unknown }[];
}

/** Fold one row's outcome into running stats (shared by dry-run and apply). */
export function tallyConversion(
  stats: ConversionStats,
  before: unknown,
  outcome: ConvertOutcome,
  sampleLimit = 5,
): void {
  if (before === undefined || before === null) return;
  stats.withValue++;
  if (outcome.lossy) stats.dropped++;
  else stats.converted++;
  if (stats.samples.length < sampleLimit) {
    stats.samples.push({ before, after: outcome.value });
  }
}

export function emptyStats(): ConversionStats {
  return { withValue: 0, converted: 0, dropped: 0, samples: [] };
}
