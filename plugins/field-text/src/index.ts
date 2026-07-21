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
  /** Value transform applied on save (legacy transforms). */
  transform?: "uppercase" | "lowercase" | "capitalize" | "trim" | "slug";
}

function applyTransform(value: string, transform: TextConfig["transform"]): string {
  switch (transform) {
    case "uppercase":
      return value.toUpperCase();
    case "lowercase":
      return value.toLowerCase();
    case "capitalize":
      return value.charAt(0).toUpperCase() + value.slice(1);
    case "trim":
      return value.trim();
    case "slug":
      return value
        .toLowerCase()
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
    default:
      return value;
  }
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
      normalize(value: FieldValue, config: TextConfig) {
        return typeof value === "string" ? applyTransform(value, config.transform) : value;
      },
      toText(value) {
        return typeof value === "string" ? value : "";
      },
    },
  ],
});
