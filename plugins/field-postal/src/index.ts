import { definePlugin, invalid, valid, type FieldValue } from "@simitless/plugin-sdk";

const POSTAL_RE = /^[A-Za-z0-9][A-Za-z0-9 -]{1,10}$/;

export default definePlugin({
  name: "@simitless/field-postal",
  version: "0.1.0",
  fieldTypes: [
    {
      kind: "postal",
      name: "Postal code",
      operators: ["eq", "neq", "contains", "empty", "notEmpty"],
      validate(value: FieldValue) {
        if (typeof value !== "string") return invalid("expected a string");
        if (!POSTAL_RE.test(value)) return invalid("not a valid postal code");
        return valid;
      },
      normalize(value) {
        return typeof value === "string" ? value.trim().toUpperCase() : value;
      },
      deserialize(raw) {
        return raw == null ? "" : String(raw).trim().toUpperCase();
      },
      toText(value) {
        return typeof value === "string" ? value : "";
      },
    },
  ],
});
