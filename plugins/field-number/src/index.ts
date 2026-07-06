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
      toText(value) {
        return typeof value === "number" ? String(value) : "";
      },
    },
  ],
});
