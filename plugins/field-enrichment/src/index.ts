import { createHash } from "node:crypto";
import { type CalculationConfig, evaluateFormula, formulaOf } from "@simitless/field-calculation";
import { defineFieldType, definePlugin, type FieldValue } from "@simitless/plugin-sdk";
import { z } from "zod";

/**
 * Enrichment field — an external API response as a STORED value with
 * provenance, instead of a network call inside a formula.
 *
 * This is the shape §11 of docs/FORMULA-FUNCTIONS.md argues for, and the
 * replacement for legacy's 70 `addressInfo*` formula functions (which fetched
 * OpenCage inline, per evaluation, with one shared hardcoded key and a "cache
 * this" TODO that never happened):
 *
 *  - the INPUT is an ordinary deterministic formula over the row
 *    (`concat({{f-street}}, ", ", {{f-city}})`), reusing the whole formula
 *    engine;
 *  - the FETCH runs out of band after the write (modules/entries/enrich.ts),
 *    never inside it, and only when the input or source actually changed —
 *    the stored `hash` is the change detector;
 *  - the RESULT is stored with provenance (`input`, `source`, `fetchedAt`),
 *    so recomputation reproduces the stored fact instead of depending on what
 *    a third party answers today — which is what keeps the audit story intact;
 *  - formulas then read the field like any other value:
 *    `getfield({{f-geocoded}}, "lat")`.
 *
 * The stored value is machine-managed: entry write routes treat enrichment
 * fields as implicitly read-only (see readOnlyFieldErrors), so provenance
 * cannot be forged through the API.
 */

/** A formula, stored like a calculation field's ({tree} canonical, {formula} text). */
const inputFormulaSchema = z.object({
  tree: z.unknown().optional(),
  formula: z.string().optional(),
});

export type InputFormula = z.infer<typeof inputFormulaSchema>;

/**
 * Every key here is `.catch`-guarded, and that is the same call
 * `field-identifier` makes about its `prefix`: none of this config decides
 * whether a stored value is valid — the value is written by the server-side
 * enrichment pass, not by the config — so a half-edited `urlTemplate` must not
 * start rejecting the values already fetched under the old one.
 */
const configSchema = z.object({
  /** Formula producing the lookup input — the single-placeholder form. */
  input: inputFormulaSchema.optional().catch(undefined),
  /**
   * Named inputs for templates that need several values — `{lat}`/`{lon}`,
   * `{country}`/`{vat}`. Each value is URL-encoded independently, which is
   * why this exists: one composed `{input}` would encode the `/` between
   * path segments and break every path-style API.
   */
  inputs: z.record(z.string(), inputFormulaSchema).optional().catch(undefined),
  /**
   * The source URL; each `{name}` is replaced with the URL-encoded value of
   * the matching input (`{input}` for the single form). Fetched through the
   * connector-http SSRF guard (public hosts only, size and redirect bounded)
   * by the server-side enrichment pass.
   */
  urlTemplate: z.string().optional().catch(undefined),
  /** Dot-path into the JSON response to keep (default: the whole response). */
  resultPath: z.string().optional().catch(undefined),
  /**
   * Request headers, e.g. `{ "Authorization": "Bearer {secret:INSEE_KEY}" }`.
   * `{secret:NAME}` references (usable in `urlTemplate` too) are resolved
   * server-side at fetch time from the workspace credential store — the
   * secret itself never appears in this config, so exports, templates and
   * config history carry only the name.
   */
  headers: z.record(z.string(), z.string()).optional().catch(undefined),
});

export type EnrichmentConfig = z.infer<typeof configSchema>;

/**
 * What an enriched cell holds — and what makes it recognisable as
 * platform-written rather than hand-posted: the three provenance fields.
 * `null` is a value too, so the schema is nullish: an enrichment field that
 * has not been fetched yet is not an error.
 */
const PLATFORM_WRITTEN = "enrichment values are set by the platform, not by hand";
/** Reads after `firstIssue`'s path prefix: "input: is written by the platform…". */
const KEY_WRITTEN = "is written by the platform, not by hand";

const enrichedSchema = z
  .object(
    {
      // `.optional()` is load-bearing: a bare `z.unknown()` inside `z.object`
      // still *requires* the key in zod 4, so a fetched value with no `error`
      // would have failed — which the comparison caught as 15 rows the old
      // code accepted.
      value: z.unknown().optional(),
      /** The input the fetch was made with — provenance, and half the change detector. */
      input: z.string({ error: KEY_WRITTEN }),
      /** hash(input + urlTemplate + resultPath): fetch again only when this drifts. */
      hash: z.string({ error: KEY_WRITTEN }),
      /** Hostname the value came from. */
      source: z.unknown().optional(),
      fetchedAt: z.string({ error: KEY_WRITTEN }),
      /** Set instead of `value` when the last fetch failed. */
      error: z.unknown().optional(),
    },
    { error: PLATFORM_WRITTEN },
  )
  .nullish();

export interface EnrichedValue {
  value: unknown;
  input: string;
  hash: string;
  source: string;
  fetchedAt: string;
  error?: string;
}

/** The change-detector hash for a set of inputs under a given config. */
export function enrichmentHash(config: EnrichmentConfig, inputs: Record<string, string>): string {
  const ordered = Object.fromEntries(Object.entries(inputs).sort(([a], [b]) => a.localeCompare(b)));
  return createHash("sha256")
    .update(JSON.stringify([ordered, config.urlTemplate ?? "", config.resultPath ?? ""]))
    .digest("hex")
    .slice(0, 32);
}

/**
 * Evaluate ONE input formula over a row; null when unconfigured or blank.
 *
 * `zone` is the workspace's (#473), the zone a calculation field's formula
 * reads dates in since B132, so `day({{when}})` or `today()` gives the same
 * answer in both kinds of field. Without it the input was UTC's: a lookup
 * keyed on today's date asked for tomorrow every evening west of Greenwich.
 */
function evaluateInput(
  formula: InputFormula | undefined,
  data: Record<string, FieldValue>,
  zone?: string,
): string | null {
  const resolved = formulaOf((formula ?? null) as CalculationConfig | null);
  if (resolved === null) return null;
  const value = evaluateFormula(resolved, data, zone ? { zone } : undefined);
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (text === "" || text.startsWith("#ERR")) return null;
  return text;
}

/**
 * All of a field's inputs evaluated over a row, keyed by placeholder name
 * (`input` for the single form). Null when ANY configured input is blank or
 * erroring — a partial URL (`…?lat=48&lon=`) would fetch garbage and then
 * cache it under a hash, so an incomplete row simply isn't fetched yet.
 */
export function enrichmentInputs(
  config: EnrichmentConfig,
  data: Record<string, FieldValue>,
  zone?: string,
): Record<string, string> | null {
  const named = Object.entries(config.inputs ?? {});
  const specs: [string, InputFormula | undefined][] =
    named.length > 0 ? named : [["input", config.input]];
  const inputs: Record<string, string> = {};
  for (const [name, formula] of specs) {
    if (!/^[a-z][a-z0-9_]*$/i.test(name)) return null;
    const value = evaluateInput(formula, data, zone);
    if (value === null) return null;
    inputs[name] = value;
  }
  return inputs;
}

/** Legacy single-input accessor, kept for callers that predate named inputs. */
export function enrichmentInput(
  config: EnrichmentConfig,
  data: Record<string, FieldValue>,
  zone?: string,
): string | null {
  return enrichmentInputs(config, data, zone)?.input ?? null;
}

/** `{name}` placeholders substituted, each value URL-encoded independently. */
export function fillUrlTemplate(template: string, inputs: Record<string, string>): string {
  return template.replaceAll(/\{([a-z][a-z0-9_]*)\}/gi, (whole, name: string) =>
    name in inputs ? encodeURIComponent(inputs[name]!) : whole,
  );
}

/**
 * What this cell SHOULD be fetched with right now, or null when the field is
 * not fetchable (no source, no input). The caller compares `hash` with the
 * stored value's to decide whether a fetch is actually due.
 */
export function pendingEnrichment(
  config: EnrichmentConfig,
  data: Record<string, FieldValue>,
  zone?: string,
): { inputs: Record<string, string>; url: string; hash: string } | null {
  const template = typeof config.urlTemplate === "string" ? config.urlTemplate.trim() : "";
  if (template === "") return null;
  const inputs = enrichmentInputs(config, data, zone);
  if (inputs === null) return null;
  return {
    inputs,
    url: fillUrlTemplate(template, inputs),
    hash: enrichmentHash(config, inputs),
  };
}

export default definePlugin({
  name: "@simitless/field-enrichment",
  version: "0.1.0",
  fieldTypes: [
    defineFieldType({
      kind: "enrichment",
      name: "Enrichment (external lookup)",
      operators: ["empty", "notEmpty", "contains"],
      config: configSchema,
      // The value is server-managed; the write routes already refuse client
      // changes (implicit read-only). The declaration only rejects values that
      // are not the stored shape, so a direct API caller cannot store junk.
      value: enrichedSchema,
      toText(value) {
        if (!value) return "";
        if (value.error) return `error: ${value.error}`;
        return typeof value.value === "string" ? value.value : JSON.stringify(value.value ?? null);
      },
    }),
  ],
});
