import { definePlugin, invalid, valid, type FieldValue } from "@simitless/plugin-sdk";

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

/** Stored as "#RRGGBB". */
export default definePlugin({
  name: "@simitless/field-color",
  version: "0.1.0",
  fieldTypes: [
    {
      kind: "color",
      name: "Color",
      operators: ["eq", "neq", "empty", "notEmpty"],
      validate(value: FieldValue) {
        if (typeof value !== "string") return invalid("expected a string");
        if (!HEX_RE.test(value)) return invalid("expected a #RRGGBB color");
        return valid;
      },
      deserialize(raw) {
        const text = String(raw ?? "").trim();
        if (HEX_RE.test(text)) return text.toLowerCase();
        if (/^[0-9a-fA-F]{6}$/.test(text)) return `#${text.toLowerCase()}`;
        return null;
      },
      toText(value) {
        return typeof value === "string" ? value : "";
      },
    },
  ],
});
