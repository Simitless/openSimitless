import { definePlugin, invalid, valid, type FieldValue } from "@simitless/plugin-sdk";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default definePlugin({
  name: "@simitless/field-email",
  version: "0.1.0",
  fieldTypes: [
    {
      kind: "email",
      name: "Email",
      operators: ["eq", "neq", "contains", "empty", "notEmpty"],
      validate(value: FieldValue) {
        if (typeof value !== "string") return invalid("expected a string");
        if (!EMAIL_RE.test(value)) return invalid("not a valid email address");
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
