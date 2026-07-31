import { defineFieldType, definePlugin } from "@simitless/plugin-sdk";
import { z } from "zod";

/**
 * `.catch` because the prefix decides nothing about whether a value is valid —
 * it only seeds `generateDefault`. Rejecting the config would stop every write
 * to a field that was working, which is the `valuesuggest` mistake: an
 * unreadable config is worth reporting exactly when it decides validity.
 */
const config = z.object({ prefix: z.string().optional().catch(undefined) });

export type IdentifierConfig = z.infer<typeof config>;

/**
 * Auto-generated identifiers (legacy identicode/identitext). Values are
 * generated server-side via generateDefault when an entry is created
 * without one; users may also supply their own.
 */
function identifierKind(kind: string, name: string, generate: (prefix: string) => string) {
  return defineFieldType({
    kind,
    name,
    operators: ["eq", "neq", "contains", "empty", "notEmpty"],
    config,
    // Both bounds are shape: nothing generates or accepts an identifier
    // outside them, so no stored value can fall foul of them later.
    value: z
      .string({ error: "expected a non-empty string" })
      .refine((value) => value.trim().length > 0, { error: "expected a non-empty string" })
      .max(64, { error: "at most 64 characters" }),
    generateDefault(config) {
      return generate(config.prefix ?? "");
    },
    deserialize(raw) {
      return raw == null ? null : String(raw).trim();
    },
    toText(value) {
      return value;
    },
  });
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
