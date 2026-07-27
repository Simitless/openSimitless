import {
  definePlugin,
  invalid,
  valid,
  type FieldConfig,
  type FieldValue,
} from "@simitless/plugin-sdk";

interface TagsConfig extends FieldConfig {
  maxTags?: number;
}

/** Stored as an array of non-empty strings. */
export default definePlugin({
  name: "@simitless/field-tags",
  version: "0.1.0",
  fieldTypes: [
    {
      kind: "tags",
      name: "Tags",
      operators: ["contains", "empty", "notEmpty"],
      validate(value: FieldValue, config: TagsConfig) {
        if (!Array.isArray(value)) return invalid("expected an array of tags");
        if (!value.every((tag) => typeof tag === "string" && tag.trim().length > 0))
          return invalid("every tag must be a non-empty string");
        const max = config.maxTags ?? 100;
        if (value.length > max) return invalid(`at most ${max} tags`);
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
        return Array.isArray(value) ? value.join(", ") : "";
      },
    },
    {
      // Tags constrained to a configured category list (legacy categoriestags).
      kind: "categoriestags",
      name: "Categories",
      operators: ["contains", "empty", "notEmpty"],
      validate(value: FieldValue, config: TagsConfig & { options?: string[] }) {
        if (!Array.isArray(value)) return invalid("expected an array of categories");
        const options = Array.isArray(config.options) ? config.options : [];
        if (!value.every((tag) => typeof tag === "string" && options.includes(tag)))
          return invalid(
            options.length > 0
              ? "every item must be a configured category"
              : "no categories configured",
          );
        return valid;
      },
      deserialize(raw, config: TagsConfig & { options?: string[] }) {
        const options = Array.isArray(config.options) ? config.options : [];
        return String(raw ?? "")
          .split(/[,;]/)
          .map((tag) => tag.trim())
          .filter((tag) => options.includes(tag));
      },
      toText(value) {
        return Array.isArray(value) ? value.join(", ") : "";
      },
    },
  ],
});
