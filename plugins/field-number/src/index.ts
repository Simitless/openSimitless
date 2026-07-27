import {
  definePlugin,
  invalid,
  valid,
  type FieldConfig,
  type FieldValue,
} from "@simitless/plugin-sdk";

interface NumberConfig extends FieldConfig {
  min?: number;
  max?: number;
  integer?: boolean;
  /** Value transform applied on save (legacy transforms). */
  transform?: "round" | "floor" | "ceil" | "abs";
  /** Decimal places for the round transform. */
  precision?: number;
}

function applyTransform(value: number, config: NumberConfig): number {
  switch (config.transform) {
    case "round": {
      const factor = 10 ** (config.precision ?? 0);
      return Math.round(value * factor) / factor;
    }
    case "floor":
      return Math.floor(value);
    case "ceil":
      return Math.ceil(value);
    case "abs":
      return Math.abs(value);
    default:
      return value;
  }
}

export default definePlugin({
  name: "@simitless/field-number",
  version: "0.1.0",
  fieldTypes: [
    {
      kind: "number",
      name: "Number",
      operators: ["eq", "neq", "gt", "gte", "lt", "lte", "between", "empty", "notEmpty"],
      validate(value: FieldValue, config: NumberConfig) {
        if (typeof value !== "number" || !Number.isFinite(value))
          return invalid("expected a finite number");
        if (config.integer && !Number.isInteger(value))
          return invalid("expected an integer");
        if (config.min !== undefined && value < config.min)
          return invalid(`must be >= ${config.min}`);
        if (config.max !== undefined && value > config.max)
          return invalid(`must be <= ${config.max}`);
        return valid;
      },
      deserialize(raw) {
        if (typeof raw === "number") return raw;
        const parsed = Number(String(raw).replace(",", "."));
        return Number.isFinite(parsed) ? parsed : null;
      },
      normalize(value: FieldValue, config: NumberConfig) {
        return typeof value === "number" && Number.isFinite(value)
          ? applyTransform(value, config)
          : value;
      },
      toText(value) {
        return typeof value === "number" ? String(value) : "";
      },
    },
  ],
});
