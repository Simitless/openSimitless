import {
  definePlugin,
  valid,
  type ComputeContext,
  type FieldConfig,
  type FieldValue,
} from "@simitless/plugin-sdk";
import { evaluateFormula } from "./evaluator";

export interface CalculationConfig extends FieldConfig {
  formula?: string;
}

/**
 * Computed field (legacy data/calculation). The formula references sibling
 * fields as {{fieldId}} and is re-evaluated server-side on every write via
 * the SDK compute hook; client-supplied values are discarded. Cross-entry
 * functions — parent("fieldId"), ref("relFieldId","fieldId"),
 * refs("relFieldId","fieldId") — read the host-resolved ComputeContext.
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
      compute(data: Record<string, FieldValue>, config: CalculationConfig, context?: ComputeContext) {
        if (typeof config.formula !== "string" || config.formula.trim() === "") return null;
        return evaluateFormula(config.formula, data, context);
      },
      toText(value) {
        return value === undefined || value === null ? "" : String(value);
      },
    },
  ],
});

export {
  evaluateFormula,
  functionHelp,
  functionNames,
  registerFormulaFunctions,
  usesCrossEntryData,
  FUNCTIONS,
} from "./evaluator";
