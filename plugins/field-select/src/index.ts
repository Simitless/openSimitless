import {
  definePlugin,
  invalid,
  valid,
  type FieldConfig,
  type FieldTypePlugin,
  type FieldValue,
} from "@simitless/plugin-sdk";

export interface SelectConfig extends FieldConfig {
  options?: string[];
}

/**
 * Legacy simitless-pro had many select widgets (valueselect, dropdownselect,
 * buttonselect, namedselect, …) over the same stored shape: one string from
 * a configured options list. We port the two most used as distinct kinds.
 */
function selectKind(kind: string, name: string): FieldTypePlugin {
  return {
    kind,
    name,
    operators: ["eq", "neq", "empty", "notEmpty"],
    validate(value: FieldValue, config: SelectConfig) {
      if (typeof value !== "string") return invalid("expected a string");
      const options = config.options ?? [];
      if (!options.includes(value))
        return invalid(options.length > 0 ? "not one of the configured options" : "no options configured");
      return valid;
    },
    deserialize(raw, config: SelectConfig) {
      const text = String(raw ?? "").trim();
      return (config.options ?? []).includes(text) ? text : null;
    },
    toText(value) {
      return typeof value === "string" ? value : "";
    },
  };
}

export default definePlugin({
  name: "@simitless/field-select",
  version: "0.1.0",
  fieldTypes: [
    selectKind("dropdownselect", "Dropdown select"),
    selectKind("valueselect", "Value select"),
  ],
});
