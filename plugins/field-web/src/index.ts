import { definePlugin, invalid, valid, type FieldValue } from "@simitless/plugin-sdk";

const HTTPISH = /^https?:\/\//i;

export interface NamedLink {
  url: string;
  name: string;
}

export function asNamedLink(value: FieldValue): NamedLink | null {
  if (typeof value !== "object" || value === null) return null;
  const candidate = value as Record<string, unknown>;
  return typeof candidate.url === "string" && typeof candidate.name === "string"
    ? { url: candidate.url, name: candidate.name }
    : null;
}

export default definePlugin({
  name: "@simitless/field-web",
  version: "0.1.0",
  fieldTypes: [
    {
      /** Embedded external content (legacy webcontent): an https URL rendered in an iframe. */
      kind: "webcontent",
      name: "Web content",
      operators: ["eq", "contains", "empty", "notEmpty"],
      validate(value: FieldValue) {
        if (typeof value !== "string") return invalid("expected a URL");
        if (!HTTPISH.test(value)) return invalid("expected an http(s) URL");
        return valid;
      },
      deserialize(raw) {
        const text = String(raw ?? "").trim();
        return HTTPISH.test(text) ? text : null;
      },
      toText(value) {
        return typeof value === "string" ? value : "";
      },
    },
    {
      /** Action button (legacy button): config-driven label + URL; no stored value. */
      kind: "button",
      name: "Button",
      operators: ["empty", "notEmpty"],
      validate: () => valid,
      toText() {
        return "";
      },
    },
    {
      /** Labelled web link (legacy namedlink): {url, name}. */
      kind: "namedlink",
      name: "Named link",
      operators: ["contains", "empty", "notEmpty"],
      validate(value: FieldValue) {
        const link = asNamedLink(value);
        if (!link) return invalid("expected {url, name}");
        if (!HTTPISH.test(link.url)) return invalid("url must be http(s)");
        if (link.name.trim() === "") return invalid("name is required");
        return valid;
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
        const link = asNamedLink(value);
        return link ? link.name : "";
      },
    },
  ],
});
