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

export interface EnrichmentConfig extends FieldConfig {
  /**
   * Formula producing the lookup input, same storage as a calculation field
   * ({tree} canonical, {formula} text spelling): `{ tree?, formula? }`.
   */
  input?: { tree?: unknown; formula?: string };
  /**
   * The source URL; `{input}` is replaced with the URL-encoded input value.
   * Fetched through the connector-http SSRF guard (public hosts only, size
   * and redirect bounded) by the server-side enrichment pass.
   */
  urlTemplate?: string;
  /** Dot-path into the JSON response to keep (default: the whole response). */
  resultPath?: string;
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

/** The change-detector hash for a given input under a given config. */
export function enrichmentHash(config: EnrichmentConfig, input: string): string {
  return createHash("sha256")
    .update(JSON.stringify([input, config.urlTemplate ?? "", config.resultPath ?? ""]))
    .digest("hex")
    .slice(0, 32);
}

/** Evaluate the input formula over a row; null when unconfigured or blank. */
export function enrichmentInput(
  config: EnrichmentConfig,
  data: Record<string, FieldValue>,
): string | null {
  const formula = formulaOf((config.input ?? null) as CalculationConfig | null);
  if (formula === null) return null;
  const value = evaluateFormula(formula, data);
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (text === "" || text.startsWith("#ERR")) return null;
  return text;
}

/**
 * What this cell SHOULD be fetched with right now, or null when the field is
 * not fetchable (no source, no input). The caller compares `hash` with the
 * stored value's to decide whether a fetch is actually due.
 */
export function pendingEnrichment(
  config: EnrichmentConfig,
  data: Record<string, FieldValue>,
): { input: string; hash: string } | null {
  if (typeof config.urlTemplate !== "string" || config.urlTemplate.trim() === "") return null;
  const input = enrichmentInput(config, data);
  if (input === null) return null;
  return { input, hash: enrichmentHash(config, input) };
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
