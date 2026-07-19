import { definePlugin, invalid, valid, type FieldValue } from "@simitless/plugin-sdk";

export function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export default definePlugin({
  name: "@simitless/field-timezone",
  version: "0.1.0",
  fieldTypes: [
    {
      kind: "timezone",
      name: "Time zone",
      operators: ["eq", "neq", "empty", "notEmpty"],
      validate(value: FieldValue) {
        if (typeof value !== "string") return invalid("expected a string");
        if (!isValidTimeZone(value)) return invalid("not a valid IANA time zone");
        return valid;
      },
      deserialize(raw) {
        const text = String(raw ?? "").trim();
        return isValidTimeZone(text) ? text : null;
      },
      toText(value) {
        return typeof value === "string" ? value : "";
      },
    },
  ],
});
