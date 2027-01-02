import { z } from "zod";
import { FORMULA_AST_VERSION, printFormula } from "./ast";
import { type Formula, parseFormula } from "./evaluator";

/**
 * A calculation field's stored configuration.
 *
 * `tree` is canonical; `formula` is the text spelling kept for compatibility
 * with configs written before the tree existed (and for anything that hand-authors
 * a formula as a string, such as an import or the AI generator). When both are
 * present the tree wins — it is what the editors read and write.
 */
/**
 * When the formula runs (legacy calc / initcalc / manualcalc):
 *  - "auto"   — recompute on every write and dependency change (default);
 *  - "init"   — compute ONCE, on create; afterwards the value is hand-editable
 *               and nothing overwrites it, not even an explicit recalculation
 *               (that would destroy exactly the corrections the mode exists
 *               to allow — a quoted price, an adjusted estimate);
 *  - "manual" — never computed during writes; only when someone explicitly
 *               asks for a recalculation.
 */
export const CALCULATION_MODES = ["auto", "init", "manual"] as const;
export type CalculationMode = (typeof CALCULATION_MODES)[number];

/**
 * Every key is `.catch`-guarded, deliberately. A calculation field's config is
 * edited while it is live — a half-typed formula, a mode from a newer build —
 * and none of it decides whether the *stored* value is valid, because the
 * value is computed rather than supplied. Rejecting the config would stop
 * writes to the whole row over a formula the maker is still editing.
 */
export const calculationConfigSchema = z.looseObject({
  /** The canonical stored formula: `{ v: 1, root: … }`. Unknown here because it comes from JSONB. */
  tree: z.unknown().optional(),
  /** Text spelling. Compatibility fallback, and what the AI generator produces. */
  formula: z.string().optional().catch(undefined),
  /** When to compute. Absent — or unrecognised — means "auto". */
  mode: z.enum(CALCULATION_MODES).optional().catch(undefined),
  /** The result is an amount of money, in this one. How it is shown, and nothing else. */
  currency: z.string().optional().catch(undefined),
});

export type CalculationConfig = z.infer<typeof calculationConfigSchema>;

/** The configured mode, defaulting unknown values to "auto". */
export function calculationMode(config: CalculationConfig | null | undefined): CalculationMode {
  return config?.mode === "init" || config?.mode === "manual" ? config.mode : "auto";
}

/**
 * The formula to evaluate, tree first, text second — the ONE place that knows
 * how a calculation field stores its formula. Everything that needs a formula
 * out of a field config (evaluation, dependency analysis, the editors) goes
 * through here, so adding a third spelling later touches one function.
 */
export function formulaOf(config: CalculationConfig | null | undefined): Formula | null {
  if (!config) return null;
  if (config.tree !== null && typeof config.tree === "object") {
    return config.tree as Formula;
  }
  const text = config.formula;
  return typeof text === "string" && text.trim() !== "" ? text : null;
}

/**
 * The text spelling of a config's formula, for display and for seeding the text
 * editor from a tree. Null when there is no formula or it will not print.
 */
export function formulaText(config: CalculationConfig | null | undefined): string | null {
  const formula = formulaOf(config);
  if (formula === null) return null;
  if (typeof formula === "string") return formula;
  try {
    return printFormula("v" in formula ? formula.root : formula);
  } catch {
    return null;
  }
}

/**
 * Normalise a config so the tree is present and canonical: text in, tree out.
 *
 * Called on the write path so a formula authored as text is stored the same way
 * as one built graphically — otherwise the two editors would disagree about
 * which field they read, which is the exact failure the tree exists to prevent.
 * Throws on a syntax error, so a broken formula is rejected at save time rather
 * than becoming `#ERR:` on every row afterwards.
 */
export function normalizeCalculationConfig(config: CalculationConfig): CalculationConfig {
  const text = typeof config.formula === "string" ? config.formula.trim() : "";
  if (config.tree !== null && typeof config.tree === "object") return config;
  if (text === "") return config;
  return { ...config, tree: { v: FORMULA_AST_VERSION, root: parseFormula(text) } };
}
