import { createHash } from "node:crypto";
import {
  definePlugin,
  invalid,
  valid,
  type FieldConfig,
  type FieldValue,
} from "@simitless/plugin-sdk";
import { evaluateFormula, formulaOf, type CalculationConfig } from "@simitless/field-calculation";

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
export interface InputFormula {
  tree?: unknown;
  formula?: string;
}

export interface EnrichmentConfig extends FieldConfig {
  /** Formula producing the lookup input — the single-placeholder form. */
  input?: InputFormula;
  /**
   * Named inputs for templates that need several values — `{lat}`/`{lon}`,
   * `{country}`/`{vat}`. Each value is URL-encoded independently, which is
   * why this exists: one composed `{input}` would encode the `/` between
   * path segments and break every path-style API.
   */
  inputs?: Record<string, InputFormula>;
  /**
   * The source URL; each `{name}` is replaced with the URL-encoded value of
   * the matching input (`{input}` for the single form). Fetched through the
   * connector-http SSRF guard (public hosts only, size and redirect bounded)
   * by the server-side enrichment pass.
   */
  urlTemplate?: string;
  /** Dot-path into the JSON response to keep (default: the whole response). */
  resultPath?: string;
  /**
   * Request headers, e.g. `{ "Authorization": "Bearer {secret:INSEE_KEY}" }`.
   * `{secret:NAME}` references (usable in `urlTemplate` too) are resolved
   * server-side at fetch time from the workspace credential store — the
   * secret itself never appears in this config, so exports, templates and
   * config history carry only the name.
   */
  headers?: Record<string, string>;
}

/** What an enriched cell holds. */
export interface EnrichedValue {
  value: unknown;
  /** The input the fetch was made with — provenance, and half the change detector. */
  input: string;
  /** hash(input + urlTemplate + resultPath): fetch again only when this drifts. */
  hash: string;
  /** Hostname the value came from. */
  source: string;
  fetchedAt: string;
  /** Set instead of `value` when the last fetch failed. */
  error?: string;
}

/** The change-detector hash for a set of inputs under a given config. */
export function enrichmentHash(
  config: EnrichmentConfig,
  inputs: Record<string, string>,
): string {
  const ordered = Object.fromEntries(
    Object.entries(inputs).sort(([a], [b]) => a.localeCompare(b)),
  );
  return createHash("sha256")
    .update(JSON.stringify([ordered, config.urlTemplate ?? "", config.resultPath ?? ""]))
    .digest("hex")
    .slice(0, 32);
}

/** Evaluate ONE input formula over a row; null when unconfigured or blank. */
function evaluateInput(
  formula: InputFormula | undefined,
  data: Record<string, FieldValue>,
): string | null {
  const resolved = formulaOf((formula ?? null) as CalculationConfig | null);
  if (resolved === null) return null;
  const value = evaluateFormula(resolved, data);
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
): Record<string, string> | null {
  const named = Object.entries(config.inputs ?? {});
  const specs: [string, InputFormula | undefined][] = named.length > 0
    ? named
    : [["input", config.input]];
  const inputs: Record<string, string> = {};
  for (const [name, formula] of specs) {
    if (!/^[a-z][a-z0-9_]*$/i.test(name)) return null;
    const value = evaluateInput(formula, data);
    if (value === null) return null;
    inputs[name] = value;
  }
  return inputs;
}

/** Legacy single-input accessor, kept for callers that predate named inputs. */
export function enrichmentInput(
  config: EnrichmentConfig,
  data: Record<string, FieldValue>,
): string | null {
  return enrichmentInputs(config, data)?.input ?? null;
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
): { inputs: Record<string, string>; url: string; hash: string } | null {
  const template = typeof config.urlTemplate === "string" ? config.urlTemplate.trim() : "";
  if (template === "") return null;
  const inputs = enrichmentInputs(config, data);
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
    {
      kind: "enrichment",
      name: "Enrichment (external lookup)",
      operators: ["empty", "notEmpty", "contains"],
      // The value is server-managed; the write routes already refuse client
      // changes (implicit read-only). Validation only rejects values that are
      // not the stored shape, so a direct API caller cannot store junk.
      validate(value: FieldValue) {
        if (value === undefined || value === null) return valid;
        const candidate = value as Partial<EnrichedValue> | null;
        if (
          candidate &&
          typeof candidate === "object" &&
          typeof candidate.input === "string" &&
          typeof candidate.hash === "string" &&
          typeof candidate.fetchedAt === "string"
        )
          return valid;
        return invalid("enrichment values are set by the platform, not by hand");
      },
      toText(value) {
        const candidate = value as Partial<EnrichedValue> | null;
        if (!candidate || typeof candidate !== "object") return "";
        if (candidate.error) return `error: ${candidate.error}`;
        return typeof candidate.value === "string"
          ? candidate.value
          : JSON.stringify(candidate.value ?? null);
      },
    },
  ],
});
