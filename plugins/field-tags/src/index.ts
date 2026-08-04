import { defineFieldType, definePlugin, invalid, valid } from "@simitless/plugin-sdk";
import { z } from "zod";

const tagsConfig = z.object({
  maxTags: z.number().optional(),
  /** B30 (legacy opts.maxchar): longest allowed tag, in characters. */
  maxTagLength: z.number().optional().catch(undefined),
});
const categoriesConfig = z.object({
  maxTags: z.number().optional(),
  options: z.array(z.string()).optional(),
});

/** Stored as an array of non-empty strings. */
export default definePlugin({
  name: "@simitless/field-tags",
  version: "0.1.0",
  fieldTypes: [
    defineFieldType({
      kind: "tags",
      name: "Tags",
      operators: ["contains", "empty", "notEmpty"],
      config: tagsConfig,
      // The shape — a list of strings — is the schema's business. Whether each
      // one is non-empty, and how many there may be, are rules: `maxTags` is a
      // config bound a maker can tighten under values already stored, and a
      // read must not blank them.
      value: z.array(z.string({ error: "every tag must be a non-empty string" }), {
        error: "expected an array of tags",
      }),
      validate(value, config) {
        if (!value.every((tag) => tag.trim().length > 0))
          return invalid("every tag must be a non-empty string");
        const max = config.maxTags ?? 100;
        if (value.length > max) return invalid(`at most ${max} tags`);
        // A rule, not shape: tightening the limit must not blank stored tags.
        const maxLength = config.maxTagLength;
        if (typeof maxLength === "number" && maxLength > 0) {
          const over = value.find((tag) => tag.length > maxLength);
          if (over !== undefined)
            return invalid(`tag "${over.slice(0, 20)}…" is longer than ${maxLength} characters`);
        }
        return valid;
      },
      deserialize(raw) {
        if (Array.isArray(raw)) return raw.map(String).filter((tag) => tag.trim().length > 0);
        return String(raw ?? "")
          .split(/[,;]/)
          .map((tag) => tag.trim())
          .filter(Boolean);
      },
      toText(value) {
        return value.join(", ");
      },
    }),
    defineFieldType({
      // Tags constrained to a configured category list (legacy categoriestags).
      kind: "categoriestags",
      name: "Categories",
      operators: ["contains", "empty", "notEmpty"],
      config: categoriesConfig,
      value: z.array(z.string({ error: "every item must be a configured category" }), {
        error: "expected an array of categories",
      }),
      // Membership of a configured list is deliberately NOT in the schema:
      // deleting an option would otherwise blank every stored value that used
      // it, on every read, rather than merely failing the next write.
      validate(value, config) {
        const options = config.options ?? [];
        return value.every((tag) => options.includes(tag))
          ? valid
          : invalid(
              options.length > 0
                ? "every item must be a configured category"
                : "no categories configured",
            );
      },
      deserialize(raw, config) {
        const options = config.options ?? [];
        return String(raw ?? "")
          .split(/[,;]/)
          .map((tag) => tag.trim())
          .filter((tag) => options.includes(tag));
      },
      toText(value) {
        return value.join(", ");
      },
    }),
  ],
});
