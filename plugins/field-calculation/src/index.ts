import {
  definePlugin,
  valid,
  type ComputeContext,
  type ComputePhase,
  type FieldValue,
} from "@simitless/plugin-sdk";
import { calculationMode, formulaOf, type CalculationConfig } from "./config";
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
 */
export default definePlugin({
  name: "@simitless/field-calculation",
  version: "0.1.0",
  fieldTypes: [
    {
      kind: "calculation",
      name: "Calculation",
      operators: ["eq", "neq", "contains", "gt", "gte", "lt", "lte", "empty", "notEmpty"],
      // Values are server-computed; nothing user-supplied to validate.
      validate: () => valid,
      compute(
        data: Record<string, FieldValue>,
        config: CalculationConfig,
        context?: ComputeContext,
      ) {
        const formula = formulaOf(config);
        if (formula === null) return null;
        return evaluateFormula(formula, data, context);
      },
      // Calculation modes (legacy calc/initcalc/manualcalc) — see CalculationMode.
      shouldCompute(config: CalculationConfig, phase: ComputePhase) {
        const mode = calculationMode(config);
        if (mode === "auto") return true;
        if (mode === "init") return phase === "create";
        return phase === "recalculate"; // manual
      },
      toText(value) {
        return value === undefined || value === null ? "" : String(value);
      },
    },
  ],
});

export {
  childrenOf,
  fieldsUsed,
  printFormula,
  printFormulaAst,
  readFormulaAst,
  validateFormulaAst,
  walkFormula,
  FORMULA_AST_VERSION,
  type FormulaAst,
  type FormulaLiteral,
  type FormulaNode,
} from "./ast";
export {
  calculationMode,
  formulaOf,
  formulaText,
  normalizeCalculationConfig,
  type CalculationConfig,
  type CalculationMode,
} from "./config";
export {
  evaluateFormula,
  evaluateFormulaTraced,
  formulaCalls,
  formulaFields,
  functionHelp,
  functionNames,
  parseFormula,
  registerFormulaFunctions,
  usesBacklinks,
  usesCrossEntryData,
  FUNCTIONS,
  type Formula,
} from "./evaluator";
