import {
  definePlugin,
  invalid,
  valid,
  type FieldTypePlugin,
  type FieldValue,
} from "@simitless/plugin-sdk";

/**
 * Legacy simitless-pro exposed several boolean widgets (checkbox, toggle,
 * checkicon) over the same stored shape. We port checkbox and toggle as
 * distinct kinds sharing one implementation.
 */
function booleanKind(kind: string, name: string): FieldTypePlugin {
  return {
    kind,
    name,
    operators: ["eq", "empty", "notEmpty"],
    validate(value: FieldValue) {
      return typeof value === "boolean" ? valid : invalid("expected a boolean");
    },
    deserialize(raw) {
      if (typeof raw === "boolean") return raw;
      const text = String(raw ?? "")
        .trim()
        .toLowerCase();
      if (["true", "yes", "1", "y", "oui"].includes(text)) return true;
      if (["false", "no", "0", "n", "non"].includes(text)) return false;
      return null;
    },
    toText(value) {
      return value === true ? "yes" : value === false ? "no" : "";
    },
  };
}

export default definePlugin({
  name: "@simitless/field-boolean",
  version: "0.1.0",
  fieldTypes: [
    booleanKind("checkbox", "Checkbox"),
    booleanKind("toggle", "Toggle"),
    booleanKind("checkicon", "Check icon"),
  ],
});
