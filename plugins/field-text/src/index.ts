import {
  definePlugin,
  invalid,
  valid,
  type FieldConfig,
  type FieldValue,
} from "@simitless/plugin-sdk";

interface TextConfig extends FieldConfig {
  minLength?: number;
  maxLength?: number;
}

export default definePlugin({
  name: "@simitless/field-text",
  version: "0.1.0",
  fieldTypes: [
    {
      kind: "text",
      name: "Text",
      operators: ["eq", "neq", "contains", "empty", "notEmpty"],
      validate(value: FieldValue, config: TextConfig) {
        if (typeof value !== "string") return invalid("expected a string");
        if (config.minLength !== undefined && value.length < config.minLength)
          return invalid(`must be at least ${config.minLength} characters`);
        if (config.maxLength !== undefined && value.length > config.maxLength)
          return invalid(`must be at most ${config.maxLength} characters`);
        return valid;
      },
      deserialize(raw) {
        return raw == null ? "" : String(raw);
      },
      toText(value) {
        return typeof value === "string" ? value : "";
      },
    },
  ],
});
