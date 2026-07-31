import { defineFieldType, definePlugin, invalid, valid } from "@simitless/plugin-sdk";
import { z } from "zod";

const HTTPISH = /^https?:\/\//i;

/**
 * The schema carries the *shape* — two strings — and `url must be http(s)`
 * stays a rule. The distinction matters more for an object kind than for a
 * scalar one: `asNamedLink` is the reader the client renders links with, and
 * it parses against this schema, so folding the URL check in here would make a
 * link with a bare `example.com` vanish from the UI rather than merely fail
 * its next write. A constraint belongs in the schema when a value violating it
 * should read as absent everywhere; it stays a rule when the value still means
 * something to a reader.
 */
const namedLinkSchema = z.object(
  {
    // Not the whole sentence: `firstIssue` prefixes the path, so this reads
    // "url: must be a string" and names the offending half.
    url: z.string({ error: "must be a string" }),
    name: z.string({ error: "must be a string" }),
  },
  { error: "expected {url, name}" },
);

export type NamedLink = z.infer<typeof namedLinkSchema>;

/** Read a link out of an unknown value — one parse against the declaration. */
export function asNamedLink(value: unknown): NamedLink | null {
  const parsed = namedLinkSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export default definePlugin({
  name: "@simitless/field-web",
  version: "0.1.0",
  fieldTypes: [
    defineFieldType({
      /** Embedded external content (legacy webcontent): an https URL rendered in an iframe. */
      kind: "webcontent",
      name: "Web content",
      operators: ["eq", "contains", "empty", "notEmpty"],
      config: z.object({}),
      value: z
        .string({ error: "expected a URL" })
        .regex(HTTPISH, { error: "expected an http(s) URL" }),
      deserialize(raw) {
        const text = String(raw ?? "").trim();
        return HTTPISH.test(text) ? text : null;
      },
      toText(value) {
        return value;
      },
    }),
    defineFieldType({
      /**
       * Action button (legacy button): config-driven label + URL; no stored
       * value. `z.unknown()` is the honest declaration — the kind stores
       * nothing, so there is nothing to constrain, and saying `z.never()`
       * would start rejecting the rows that carry one anyway.
       */
      kind: "button",
      name: "Button",
      operators: ["empty", "notEmpty"],
      config: z.object({}),
      value: z.unknown(),
      toText() {
        return "";
      },
    }),
    defineFieldType({
      /** Labelled web link (legacy namedlink): {url, name}. */
      kind: "namedlink",
      name: "Named link",
      operators: ["contains", "empty", "notEmpty"],
      config: z.object({}),
      value: namedLinkSchema,
      validate(value) {
        if (!HTTPISH.test(value.url)) return invalid("url must be http(s)");
        return value.name.trim() === "" ? invalid("name is required") : valid;
      },
      deserialize(raw) {
        // Accept "name | url" or a bare URL from CSV imports.
        const text = String(raw ?? "").trim();
        const parts = text.split("|").map((part) => part.trim());
        if (parts.length === 2 && HTTPISH.test(parts[1]!))
          return { name: parts[0]!, url: parts[1]! };
        if (HTTPISH.test(text)) return { name: text.replace(HTTPISH, ""), url: text };
        return null;
      },
      toText(value) {
        return value.name;
      },
    }),
  ],
});
