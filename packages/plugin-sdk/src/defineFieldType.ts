import type { z } from "zod";
import type {
  ComputeContext,
  ComputePhase,
  FieldConfig,
  FieldTypePlugin,
  FieldValue,
  FilterOperator,
  ValidationResult,
  ZoneContext,
} from "./index.js";

/**
 * One declaration per kind: the value schema, the config schema and the hooks
 * together, with both types inferred from the schemas.
 *
 * DESIGN-FIELD-TYPES.md §3. Today a field type is written against
 * `FieldValue = unknown` and a `FieldConfig` with an index signature, so every
 * plugin opens by re-deriving what it already knows —
 * `if (typeof value !== "number") return invalid(…)` — and a mistyped config
 * key is silently `undefined` rather than a compile error. §1 counts **41
 * hand-written runtime narrowings** across the plugins, and 28 field plugins
 * to migrate.
 *
 * ## The schema is a runtime object, not just a type
 *
 * A plugin that merely *declared* `validate(value: number)` would be lying:
 * the platform would have to cast, and the cast breaks exactly where the
 * safety matters — a CSV import, a row written before a field was converted, a
 * payload from an inbound webhook. Parsing at the boundary is what makes the
 * type **earned** rather than asserted, which is the whole point of §3.
 *
 * ## Two of the three declaration forms
 *
 * **Fixed** — the kind always stores the same shape: `value: z.number()`.
 *
 * **Config-derived** — the shape depends on this field's own config, so
 * `value` is a function of the parsed config and stays exact in both
 * directions:
 *
 * ```ts
 * value: (config) => (config.multiple ? z.array(optionId) : optionId),
 * ```
 *
 * **Reference-derived** — the shape depends on *another field* (lookup,
 * rollup, calculation) — is §3b's third form and needs `valueOfKind`, which
 * reads the registry at parse time. It arrives with the first plugin that
 * needs it rather than being built speculatively here.
 *
 * ## Old and new side by side
 *
 * `defineFieldType` returns a plain {@link FieldTypePlugin}, so the registry,
 * the host and every existing call site take it unchanged and plugins migrate
 * one at a time (design §7). The schemas ride along as extra properties for
 * the steps that come later — the `Cell` sweep, and the OpenAPI document.
 */

/** What `defineFieldType` returns: a registry-compatible plugin that kept its schemas. */
export interface TypedFieldType<
  K extends string = string,
  VS extends z.ZodType = z.ZodType,
  CS extends z.ZodType = z.ZodType,
> extends FieldTypePlugin {
  kind: K;
  /** The value schema, or the function that derives it from a parsed config. */
  valueSchema: VS | ((config: z.infer<CS>) => VS);
  configSchema: CS;
  /** The value schema for one field's config — resolving the config-derived form. */
  valueSchemaFor(config: unknown): VS;
}

export interface TypedFieldTypeSpec<K extends string, VS extends z.ZodType, CS extends z.ZodType> {
  kind: K;
  name: string;
  operators: readonly FilterOperator[];
  config: CS;
  /** Fixed (a schema) or config-derived (a function of the parsed config). */
  value: VS | ((config: z.infer<CS>) => VS);
  /**
   * Rules the schema cannot express — a bound from the config, a cross-field
   * rule. The value arrives already parsed, so there is nothing to narrow.
   */
  validate?(value: z.infer<VS>, config: z.infer<CS>): ValidationResult;
  /** Rewrite before validation and storage. Must be idempotent. */
  normalize?(value: z.infer<VS>, config: z.infer<CS>, context: ZoneContext): z.infer<VS>;
  /** Turn an imported cell or API payload into the stored shape. Sees raw input. */
  deserialize?(raw: unknown, config: z.infer<CS>, context: ZoneContext): unknown;
  /** Null means "no default" — e.g. a sequential identifier the host allocates. */
  generateDefault?(config: z.infer<CS>): z.infer<VS> | null;
  compute?(
    data: Record<string, FieldValue>,
    config: z.infer<CS>,
    context?: ComputeContext,
  ): FieldValue;
  shouldCompute?(config: z.infer<CS>, phase: ComputePhase): boolean;
  toText?(value: z.infer<VS>, config: z.infer<CS>, context: ZoneContext): string;
  toHtml?(value: z.infer<VS>, config: z.infer<CS>, context: ZoneContext): string;
}

/**
 * The first problem in a zod error, as one line.
 *
 * The whole error would be noise in a field-level message: the reader is
 * looking at one cell, and the first reason it is wrong is the actionable one.
 */
function firstIssue(error: z.ZodError): string {
  const issue = error.issues[0];
  if (!issue) return "invalid value";
  return issue.path.length > 0 ? `${issue.path.join(".")}: ${issue.message}` : issue.message;
}

/**
 * Declare a field type. See the module docblock for the three forms and why
 * the schema is a runtime object.
 *
 * The generics are `extends z.ZodType` with `z.infer<…>` in the hooks, and
 * that spelling is load-bearing: declaring the value type directly and writing
 * `value: z.ZodType<V>` does **not** infer — every hook parameter comes back
 * `unknown` (design §8, where it is recorded as the first thing tried).
 */
export function defineFieldType<K extends string, VS extends z.ZodType, CS extends z.ZodType>(
  spec: TypedFieldTypeSpec<K, VS, CS>,
): TypedFieldType<K, VS, CS> {
  type Config = z.infer<CS>;
  type Value = z.infer<VS>;

  const valueSchemaFor = (config: Config): VS =>
    typeof spec.value === "function" ? spec.value(config) : spec.value;

  /**
   * A config that does not parse is a real answer, not a crash.
   *
   * It means someone edited the field's configuration into a shape the plugin
   * does not accept — through the API, a restored snapshot, an older build.
   * Saying so on the write path is strictly better than today's behaviour,
   * where an unreadable config silently applies none of its rules.
   */
  const parseConfig = (raw: unknown) => spec.config.safeParse(raw ?? {});

  const plugin: TypedFieldType<K, VS, CS> = {
    kind: spec.kind,
    name: spec.name,
    operators: spec.operators,
    valueSchema: spec.value,
    configSchema: spec.config,
    valueSchemaFor: (config: unknown) => {
      const parsed = parseConfig(config);
      return valueSchemaFor(parsed.success ? (parsed.data as Config) : ({} as Config));
    },

    validate(value: FieldValue, config: FieldConfig): ValidationResult {
      const parsedConfig = parseConfig(config);
      if (!parsedConfig.success) {
        return {
          ok: false,
          message: `field configuration is invalid — ${firstIssue(parsedConfig.error)}`,
        };
      }
      const parsedValue = valueSchemaFor(parsedConfig.data as Config).safeParse(value);
      // The narrowing every plugin used to write by hand, done once and from
      // the declaration rather than from a guard that can disagree with it.
      if (!parsedValue.success) return { ok: false, message: firstIssue(parsedValue.error) };
      return (
        spec.validate?.(parsedValue.data as Value, parsedConfig.data as Config) ?? { ok: true }
      );
    },
  };

  // Only the hooks the author declared are attached: the host checks for their
  // presence (`plugin.normalize ? … : value`), so synthesising no-ops would
  // change behaviour rather than preserve it.
  if (spec.normalize) {
    const normalize = spec.normalize;
    plugin.normalize = (
      value: FieldValue,
      config: FieldConfig,
      context: ZoneContext,
    ): FieldValue => {
      const parsedConfig = parseConfig(config);
      if (!parsedConfig.success) return value;
      const parsedValue = valueSchemaFor(parsedConfig.data as Config).safeParse(value);
      // Normalizing runs *before* validation, so a value that does not parse
      // is not an error here — it is one `validate` is about to report. Handing
      // it back untouched keeps the message about the value rather than about
      // a normalize that threw on the way past.
      //
      // It also decides where a refinement belongs, which caught `field-postal`
      // during the migration: its `normalize` exists to turn " ab1 " into
      // "AB1", and a value schema strict enough to reject the untrimmed input
      // would gate the very normalizer meant to fix it — the write would then
      // fail for a value the plugin could accept. **A refinement belongs in the
      // value schema unless `normalize` is what makes it true**; when it is,
      // the check goes in `validate`, which runs after.
      if (!parsedValue.success) return value;
      return normalize(
        parsedValue.data as Value,
        parsedConfig.data as Config,
        context,
      ) as FieldValue;
    };
  }

  if (spec.deserialize) {
    const deserialize = spec.deserialize;
    plugin.deserialize = (raw: unknown, config: FieldConfig, context: ZoneContext): FieldValue => {
      const parsedConfig = parseConfig(config);
      // Deserialize is the one hook whose input is meant to be raw — a CSV
      // cell, a webhook payload — so only the config is parsed for it.
      return deserialize(
        raw,
        (parsedConfig.success ? parsedConfig.data : {}) as Config,
        context,
      ) as FieldValue;
    };
  }

  if (spec.generateDefault) {
    const generateDefault = spec.generateDefault;
    plugin.generateDefault = (config: FieldConfig): FieldValue => {
      const parsedConfig = parseConfig(config);
      if (!parsedConfig.success) return null;
      return generateDefault(parsedConfig.data as Config) as FieldValue;
    };
  }

  if (spec.compute) {
    const compute = spec.compute;
    plugin.compute = (
      data: Record<string, FieldValue>,
      config: FieldConfig,
      context?: ComputeContext,
    ): FieldValue => {
      const parsedConfig = parseConfig(config);
      if (!parsedConfig.success) return null;
      return compute(data, parsedConfig.data as Config, context);
    };
  }

  if (spec.shouldCompute) {
    const shouldCompute = spec.shouldCompute;
    plugin.shouldCompute = (config: FieldConfig, phase: ComputePhase): boolean => {
      const parsedConfig = parseConfig(config);
      return parsedConfig.success ? shouldCompute(parsedConfig.data as Config, phase) : false;
    };
  }

  if (spec.toText) {
    const toText = spec.toText;
    plugin.toText = (value: FieldValue, config: FieldConfig, context: ZoneContext): string => {
      const parsedConfig = parseConfig(config);
      if (!parsedConfig.success) return "";
      const parsedValue = valueSchemaFor(parsedConfig.data as Config).safeParse(value);
      // A read path, and reads never throw on a bad value (§10 Q4): the cell
      // degrades to empty text, the export still renders, the search index
      // still builds.
      if (!parsedValue.success) return "";
      return toText(parsedValue.data as Value, parsedConfig.data as Config, context);
    };
  }

  if (spec.toHtml) {
    const toHtml = spec.toHtml;
    // Nothing for a value that does not parse, unlike `toText`: what is stored
    // is not markup, and a document that wrote it as some would be.
    plugin.toHtml = (value: FieldValue, config: FieldConfig, context: ZoneContext): string => {
      const parsedConfig = parseConfig(config);
      if (!parsedConfig.success) return "";
      const parsedValue = valueSchemaFor(parsedConfig.data as Config).safeParse(value);
      return parsedValue.success
        ? toHtml(parsedValue.data as Value, parsedConfig.data as Config, context)
        : "";
    };
  }

  return plugin;
}
