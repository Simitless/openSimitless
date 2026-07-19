import {
  definePlugin,
  invalid,
  valid,
  type FieldConfig,
  type FieldValue,
} from "@simitless/plugin-sdk";

export interface MoneyConfig extends FieldConfig {
  /** ISO 4217 code, e.g. "EUR". */
  currency?: string;
}

/** Stored as a plain number; the currency lives in the field config. */
export default definePlugin({
  name: "@simitless/field-money",
  version: "0.1.0",
  fieldTypes: [
    {
      kind: "money",
      name: "Money",
      operators: ["eq", "neq", "gt", "gte", "lt", "lte", "between", "empty", "notEmpty"],
      validate(value: FieldValue) {
        if (typeof value !== "number" || !Number.isFinite(value))
          return invalid("expected an amount");
        return valid;
      },
      deserialize(raw) {
        if (typeof raw === "number") return raw;
        const parsed = Number(
          String(raw ?? "")
            .replace(/[^\d.,-]/g, "")
            .replace(",", "."),
        );
        return Number.isFinite(parsed) ? parsed : null;
      },
      toText(value, config: MoneyConfig) {
        if (typeof value !== "number") return "";
        return `${value.toFixed(2)} ${config.currency ?? ""}`.trim();
      },
    },
  ],
});
