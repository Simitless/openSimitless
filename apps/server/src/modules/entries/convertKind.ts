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

/**
 * Kinds excluded from conversion in **both** directions: values that are not
 * plain data — computed, provenance-carrying, or id references into rows and
 * users this conversion knows nothing about.
 */
export const UNCONVERTIBLE_KINDS = new Set([
  "calculation",
  "enrichment",
  "objectselect",
  "objectsuggest",
  "multiselect",
  "userselect",
  "userstags",
]);

/**
 * Kinds whose values are uploaded objects.
 *
 * Convertible **away** but never **into**: `toText` on a file gives its name,
 * which is a reasonable thing to keep as text, while no amount of text
 * becomes a file. Legacy converted file fields too, and deleted the objects
 * as it went — which is what blocked this until storage deletion existed at
 * all. The route marks them for the orphan sweep instead of deleting inline,
 * for the same reason every other delete path does: a conversion must not
 * fail because object storage is briefly unreachable.
 */
export const FILE_KINDS = new Set(["file", "image", "audio", "video"]);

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

/**
 * Config keys that describe the FIELD, not its kind — required/unique/
 * pattern/requiredIf/readOnly/acl/defaultValue/indexed all mean the same
 * thing regardless of what kind the field converts to (a `pattern` simply
 * goes inert if the new kind's values aren't strings, the same way `unique`
 * already goes inert on a non-scalar value — see `unique.ts`/`validate.ts`,
 * neither errors, both just skip). A conversion starts the target from a
 * clean config (source-kind options/formats would be nonsense under the new
 * kind) and carries only these across.
 */
export const GENERIC_CONFIG_KEYS = [
  "required",
  "unique",
  "readOnly",
  "acl",
  "defaultValue",
  "indexed",
  "pattern",
  "requiredIf",
] as const;

/** The subset of a source field's config that survives a kind conversion. */
export function survivingConfig(sourceConfig: FieldConfig): Record<string, unknown> {
  const target: Record<string, unknown> = {};
  for (const key of GENERIC_CONFIG_KEYS) {
    if (sourceConfig[key] !== undefined) target[key] = sourceConfig[key];
  }
  return target;
}

/**
 * M59 P2 — per-conversion arguments (legacy dataMigration format/joint/
 * radix): text-level transforms applied between the source's `toText` and
 * the target's parser, so European numbers, custom-separated lists and
 * non-decimal integers convert without a manual cleanup pass.
 */
export interface ConvertArgs {
  /** "1 234,56" / "1.234,56" → "1234.56" before numeric parsing. */
  decimalComma?: boolean;
  /** Treat this string as the list separator: split on it, normalise to ", ". */
  separator?: string;
  /** Parse whole numbers in this base (2–36), emit base-10. */
  radix?: number;
}

export function applyConvertArgs(text: string, args: ConvertArgs | undefined): string {
  if (!args) return text;
  let out = text;
  if (args.radix && args.radix >= 2 && args.radix <= 36 && args.radix !== 10) {
    const trimmed = out.trim().toLowerCase();
    const negative = trimmed.startsWith("-");
    const digits = negative ? trimmed.slice(1) : trimmed;
    if (/^[0-9a-z]+$/.test(digits)) {
      const parsed = Number.parseInt(digits, args.radix);
      // parseInt tolerates out-of-base digits by truncating — round-trip to
      // be sure every digit belonged to the base before trusting the result.
      if (!Number.isNaN(parsed) && parsed.toString(args.radix) === digits.replace(/^0+(?=.)/, ""))
        out = `${negative ? "-" : ""}${parsed}`;
    }
  }
  if (args.decimalComma) {
    const trimmed = out.trim();
    if (/^-?[\d .]+,\d+$/.test(trimmed)) out = trimmed.replaceAll(/[ .]/g, "").replace(",", ".");
    else if (/^-?[\d ]+$/.test(trimmed) && trimmed.includes(" ")) out = trimmed.replaceAll(" ", "");
  }
  if (args.separator && args.separator !== "," && out.includes(args.separator)) {
    out = out
      .split(args.separator)
      .map((item) => item.trim())
      .filter((item) => item !== "")
      .join(", ");
  }
  return out;
}

/** Fold one value's option items into the seed set (respecting the cap). */
export function collectOptionItems(
  seed: Set<string>,
  registry: PluginRegistry,
  sourceKind: string,
  sourceConfig: FieldConfig,
  value: unknown,
  multi: boolean,
  /** The workspace's: an option's text is written by the server (#393). */
  zone: string,
  args?: ConvertArgs,
): void {
  if (value === undefined || value === null) return;
  const raw =
    registry.getFieldType(sourceKind)?.toText?.(value as FieldValue, sourceConfig, { zone }) ?? "";
  const text = applyConvertArgs(raw, args);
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
  /**
   * The workspace's (`resolveScopeZone`): a text value becoming a date & time
   * was typed by somebody, once, and the workspace is the best guess of where.
   */
  zone: string,
  args?: ConvertArgs,
): ConvertOutcome {
  if (value === undefined || value === null) return { value: null, lossy: false };
  const source = registry.getFieldType(sourceKind);
  const target = registry.getFieldType(targetKind);
  if (!source || !target) return { value: null, lossy: true };
  // Every surviving value leaves through the target's `normalize`, as any
  // write to that field would. Without it, "the target accepts the value
  // as-is" let a text field full of `<img onerror>` become a rich-text field
  // whose values were never sanitised: richtext's validate checks only size,
  // because sanitising is normalize's job.
  const keep = (converted: FieldValue): ConvertOutcome => {
    try {
      const value = target.normalize
        ? target.normalize(converted, targetConfig, { zone })
        : converted;
      return value === null || value === undefined
        ? { value: null, lossy: true }
        : { value, lossy: false };
    } catch {
      return { value: null, lossy: true };
    }
  };

  // 1. The target accepts the stored value as-is (same storage shape) — but
  // explicit args force the text path (a comma-decimal STRING would pass a
  // text target untransformed).
  if (!args && target.validate(value as FieldValue, targetConfig).ok) {
    return keep(value as FieldValue);
  }

  // 2. Text round-trip: source's human text (arg-transformed), target's parser.
  const text = applyConvertArgs(
    source.toText?.(value as FieldValue, sourceConfig, { zone }) ?? "",
    args,
  );
  if (text.trim() === "") return { value: null, lossy: true };
  if (target.deserialize) {
    const parsed = target.deserialize(text, targetConfig, { zone });
    if (parsed !== null && parsed !== undefined && target.validate(parsed, targetConfig).ok) {
      return keep(parsed);
    }
  } else if (target.validate(text, targetConfig).ok) {
    // No parser, but the target accepts the text form (text-family kinds).
    return keep(text);
  }
  // Args forced the text path; if that failed, as-is acceptance still counts.
  if (args && target.validate(value as FieldValue, targetConfig).ok) {
    return keep(value as FieldValue);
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
