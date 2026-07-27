import sanitizeHtml from "sanitize-html";
import { definePlugin, invalid, valid, type FieldValue } from "@simitless/plugin-sdk";

const SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    "p",
    "br",
    "strong",
    "em",
    "u",
    "s",
    "a",
    "ul",
    "ol",
    "li",
    "h1",
    "h2",
    "h3",
    "h4",
    "blockquote",
    "pre",
    "code",
    "hr",
  ],
  allowedAttributes: {
    a: ["href", "target", "rel"],
  },
  allowedSchemes: ["http", "https", "mailto"],
};

export function sanitize(html: string): string {
  return sanitizeHtml(html, SANITIZE_OPTIONS);
}

/** Rich text stored as sanitized HTML (legacy richtext, TinyMCE → TipTap). */
export default definePlugin({
  name: "@simitless/field-richtext",
  version: "0.1.0",
  fieldTypes: [
    {
      kind: "richtext",
      name: "Rich text",
      operators: ["contains", "empty", "notEmpty"],
      validate(value: FieldValue) {
        if (typeof value !== "string") return invalid("expected an HTML string");
        if (value.length > 200_000) return invalid("content too large");
        return valid;
      },
      // Server-side sanitization on every write — the client editor is not trusted.
      normalize(value) {
        return typeof value === "string" ? sanitize(value) : value;
      },
      deserialize(raw) {
        return raw == null ? "" : sanitize(String(raw));
      },
      toText(value) {
        return typeof value === "string"
          ? sanitizeHtml(value, { allowedTags: [], allowedAttributes: {} })
          : "";
      },
    },
  ],
});
