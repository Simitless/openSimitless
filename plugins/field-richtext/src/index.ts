import sanitizeHtml from "sanitize-html";
import {
  defineFieldType,
  definePlugin,
  EMBED_ID_ATTR,
  EMBED_KIND_ATTR,
  EMBED_TYPE_ATTR,
  embedAttrs,
  invalid,
  parseEmbedAttrs,
  valid,
} from "@simitless/plugin-sdk";
import { z } from "zod";

/**
 * M60 P2 — a `div` an embed can live in, and nothing else can.
 *
 * `sanitize-html` allowlists tag *names* and attribute *names*; it has no
 * opinion about attribute values. Naming `div` and its two data attributes
 * would therefore also accept `<div data-embed="../../etc" data-embed-id="">`
 * — harmless in itself, but it means the store fills with references the
 * renderer has to defend against one by one, forever.
 *
 * So the values are checked here, at the only door writes come through, and
 * the element is **rebuilt from the parse** rather than passed through: what
 * gets stored is exactly what `embedAttrs` produces for a kind from the closed
 * set and a structurally valid id. Anything else becomes a `<span>`, which is
 * not in `allowedTags`, so it is dropped — deliberately not repaired into a
 * plain div, because a half-understood embed is a thing to remove rather than
 * to keep in a shape somebody will later mistake for intact.
 *
 * The transform also strips any other attributes the div arrived with (a
 * `style`, an `onclick` the tag allowlist would have caught anyway, a `class`
 * that could collide with the app's own), so the stored node is inert markup
 * whose entire meaning is the pair of values.
 */
const embedTransform: sanitizeHtml.Transformer = (_tagName, attribs) => {
  const target = parseEmbedAttrs(attribs);
  if (!target) return { tagName: "span", attribs: {} };
  return { tagName: "div", attribs: embedAttrs(target) };
};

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
    // M60 P2 — the embed node. Only survives `embedTransform` above.
    "div",
  ],
  allowedAttributes: {
    a: ["href", "target", "rel"],
    div: [EMBED_KIND_ATTR, EMBED_ID_ATTR, EMBED_TYPE_ATTR],
  },
  allowedSchemes: ["http", "https", "mailto"],
  transformTags: { div: embedTransform },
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
