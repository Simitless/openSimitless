import {
  definePlugin,
  invalid,
  valid,
  type FieldConfig,
  type FieldValue,
} from "@simitless/plugin-sdk";

export interface RatingConfig extends FieldConfig {
  max?: number;
}

export default definePlugin({
  name: "@simitless/field-rating",
  version: "0.1.0",
  fieldTypes: [
    {
      kind: "rating",
      name: "Rating",
      operators: ["eq", "neq", "gt", "gte", "lt", "lte", "empty", "notEmpty"],
      validate(value: FieldValue, config: RatingConfig) {
        if (typeof value !== "number" || !Number.isInteger(value))
          return invalid("expected an integer rating");
        const max = config.max ?? 5;
        if (value < 0 || value > max) return invalid(`must be between 0 and ${max}`);
        return valid;
      },
      deserialize(raw) {
        const parsed = Number(raw);
        return Number.isInteger(parsed) ? parsed : null;
      },
      toText(value) {
        return typeof value === "number" ? `${value}` : "";
      },
    },
  ],
});
