import { definePlugin, invalid, valid, type FieldValue } from "@simitless/plugin-sdk";

function isValidUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export default definePlugin({
  name: "@simitless/field-url",
  version: "0.1.0",
  fieldTypes: [
    {
      kind: "url",
      name: "URL",
      operators: ["eq", "neq", "contains", "empty", "notEmpty"],
      validate(value: FieldValue) {
        if (typeof value !== "string") return invalid("expected a string");
        if (!isValidUrl(value)) return invalid("not a valid http(s) URL");
        return valid;
      },
      deserialize(raw) {
        if (raw == null) return "";
        const text = String(raw).trim();
        return text && !/^https?:\/\//i.test(text) ? `https://${text}` : text;
      },
      toText(value) {
        return typeof value === "string" ? value : "";
      },
    },
  ],
});
