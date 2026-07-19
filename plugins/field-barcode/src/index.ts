import { definePlugin, invalid, valid, type FieldValue } from "@simitless/plugin-sdk";

/** Barcode content stored as a plain string (legacy tools/barcode, CODE128). */
export default definePlugin({
  name: "@simitless/field-barcode",
  version: "0.1.0",
  fieldTypes: [
    {
      kind: "barcode",
      name: "Barcode",
      operators: ["eq", "neq", "contains", "empty", "notEmpty"],
      validate(value: FieldValue) {
        if (typeof value !== "string") return invalid("expected a string");
        if (value.length > 128) return invalid("at most 128 characters");
        return valid;
      },
      deserialize(raw) {
        return raw == null ? "" : String(raw).trim();
      },
      toText(value) {
        return typeof value === "string" ? value : "";
      },
    },
  ],
});
