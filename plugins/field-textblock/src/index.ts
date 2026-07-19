import {
  definePlugin,
  invalid,
  valid,
  type FieldConfig,
  type FieldValue,
} from "@simitless/plugin-sdk";

interface TextblockConfig extends FieldConfig {
  maxLength?: number;
}

export default definePlugin({
  name: "@simitless/field-textblock",
  version: "0.1.0",
  fieldTypes: [
    {
      kind: "textblock",
      name: "Text block",
      operators: ["contains", "empty", "notEmpty"],
      validate(value: FieldValue, config: TextblockConfig) {
        if (typeof value !== "string") return invalid("expected a string");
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
