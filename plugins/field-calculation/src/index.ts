import { defineFieldType, definePlugin } from "@simitless/plugin-sdk";
import { z } from "zod";
import { calculationConfigSchema, calculationMode, formulaOf } from "./config";
import { evaluateFormula } from "./evaluator";

/**
 * Computed field (legacy data/calculation).
 *
 * The formula is stored as a JSON tree (`config.tree`) and re-evaluated
 * server-side on every write via the SDK compute hook; client-supplied values
 * are discarded. Text (`config.formula`) is the compatibility spelling, and is
 * what the parser turns into a tree at save time.
 *
 * Cross-entry functions — parent("fieldId"), ref("relFieldId","fieldId"),
 * refs(…), backlinks(…) — read the host-resolved ComputeContext.
 *
 * ## Why the value schema is `z.unknown()`, and what became of §3b's third form
 *
 * This is the plugin DESIGN-FIELD-TYPES.md §3b named as the customer for the
 * **reference-derived** form: a value whose shape comes from somewhere other
 * than the field's own declaration, resolved through a `valueOfKind` that reads
 * the registry at parse time. With `returnType.ts` in place the shape *is*
 * knowable — `resultKindOf` reads a formula's root and answers "number",
 * "text", "boolean", "datetime" or "tags".
 *
 * Deriving the value schema from it would still be wrong, and for the reason
 * the migration's second rule already gives. The value schema is what every
 * hook parses against, and the formula is **maker-editable**: change
 * `sum(…)` to `concat(…)` and every number already stored would stop parsing —
 * blanking the column on export, on search and on every read until a
 * recomputation catches up. That is the same failure as deriving a select's
 * schema from its options list, and the same answer applies: the shape of what
 * is *stored* is `unknown`, and the result kind is advisory.
 *
 * So `resultKindOf` is exported rather than parsed against. It has real
 * consumers ahead — the conversion matrix, P2's data-quality check, and a
 * lookup or rollup field wanting to know what it is pointing at — and those
 * read a declared type without gating a read on it. The reference-derived form
 * stays unbuilt: it will be earned by a kind whose value is *supplied* against
 * another field's type, not computed from a formula.
 */
export default definePlugin({
  name: "@simitless/field-calculation",
  version: "0.1.0",
  fieldTypes: [
    defineFieldType({
      kind: "calculation",
      name: "Calculation",
      operators: ["eq", "neq", "contains", "gt", "gte", "lt", "lte", "empty", "notEmpty"],
      config: calculationConfigSchema,
      // Values are server-computed; nothing user-supplied to validate, and
      // nothing to narrow either — see the module docblock.
      value: z.unknown(),
      compute(data, config, context) {
        const formula = formulaOf(config);
        if (formula === null) return null;
        return evaluateFormula(formula, data, context);
      },
      // Calculation modes (legacy calc/initcalc/manualcalc) — see CalculationMode.
      shouldCompute(config, phase) {
        const mode = calculationMode(config);
        if (mode === "auto") return true;
        if (mode === "init") return phase === "create";
        return phase === "recalculate"; // manual
      },
      toText(value) {
        return value === undefined || value === null ? "" : String(value);
      },
    }),
  ],
});

export {
  childrenOf,
  FORMULA_AST_VERSION,
  type FormulaAst,
  type FormulaLiteral,
  type FormulaNode,
  fieldsUsed,
  printFormula,
  printFormulaAst,
  readFormulaAst,
  validateFormulaAst,
  walkFormula,
} from "./ast";
export {
  CALCULATION_MODES,
  type CalculationConfig,
  type CalculationMode,
  calculationConfigSchema,
  calculationMode,
  formulaOf,
  formulaText,
  normalizeCalculationConfig,
} from "./config";
export {
  evaluateFormula,
  evaluateFormulaTraced,
  type Formula,
  FUNCTIONS,
  formulaCalls,
  formulaFields,
  functionHelp,
  functionNames,
  parseFormula,
  registerFormulaFunctions,
  usesBacklinks,
  usesCrossEntryData,
} from "./evaluator";
export { resultKindOf, returnTypeOf, returnTypeOfNode } from "./returnType";
export { type FormulaType, signatureFor } from "./signatures";
