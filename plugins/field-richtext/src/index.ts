import sanitizeHtml from "sanitize-html";
import { defineFieldType, definePlugin, invalid, valid } from "@simitless/plugin-sdk";
import { z } from "zod";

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
    defineFieldType({
      kind: "richtext",
      name: "Rich text",
      operators: ["contains", "empty", "notEmpty"],
      config: z.object({}),
      value: z.string({ error: "expected an HTML string" }),
      // A size limit refuses a write; it must not stop an oversized document
      // that is already stored from rendering.
      validate(value) {
        return value.length > 200_000 ? invalid("content too large") : valid;
      },
      // Server-side sanitization on every write — the client editor is not trusted.
      normalize(value) {
        return sanitize(value);
      },
      deserialize(raw) {
        return raw == null ? "" : sanitize(String(raw));
      },
      toText(value) {
        return sanitizeHtml(value, { allowedTags: [], allowedAttributes: {} });
      },
    }),
  ],
});
