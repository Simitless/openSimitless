import {
  definePlugin,
  invalid,
  valid,
  type FieldConfig,
  type FieldTypePlugin,
  type FieldValue,
} from "@simitless/plugin-sdk";

export interface IdentifierConfig extends FieldConfig {
  prefix?: string;
}

function prefixOf(config: IdentifierConfig): string {
  return typeof config.prefix === "string" ? config.prefix : "";
}

/**
 * Auto-generated identifiers (legacy identicode/identitext). Values are
 * generated server-side via generateDefault when an entry is created
 * without one; users may also supply their own.
 */
function identifierKind(
  kind: string,
  name: string,
  generate: (prefix: string) => string,
): FieldTypePlugin {
  return {
    kind,
    name,
    operators: ["eq", "neq", "contains", "empty", "notEmpty"],
    validate(value: FieldValue) {
      if (typeof value !== "string" || value.trim().length === 0)
        return invalid("expected a non-empty string");
      if (value.length > 64) return invalid("at most 64 characters");
      return valid;
    },
    generateDefault(config: IdentifierConfig) {
      return generate(prefixOf(config));
    },
    deserialize(raw) {
      return raw == null ? null : String(raw).trim();
    },
    toText(value) {
      return typeof value === "string" ? value : "";
    },
  };
}

export default definePlugin({
  name: "@simitless/field-identifier",
  version: "0.1.0",
  fieldTypes: [
    identifierKind("identicode", "Identifier code", (prefix) => {
      const stamp = Date.now().toString(36).toUpperCase();
      const noise = Math.random().toString(36).slice(2, 6).toUpperCase();
      return `${prefix}${stamp}-${noise}`;
    }),
    identifierKind("identitext", "Identifier text", (prefix) => {
      const noise = Math.random().toString(36).slice(2, 10);
      return `${prefix}${noise}`;
    }),
  ],
});
