import { defineFieldType, definePlugin } from "@simitless/plugin-sdk";
import { z } from "zod";

/**
 * `.catch` because the prefix decides nothing about whether a value is valid —
 * it only seeds `generateDefault`. Rejecting the config would stop every write
 * to a field that was working, which is the `valuesuggest` mistake: an
 * unreadable config is worth reporting exactly when it decides validity.
 */
const config = z.object({
  prefix: z.string().optional().catch(undefined),
  /**
   * B30 sequential mode (legacy globalIncr/numIncr/upIncr, made declarative):
   * number records 1, 2, 3… instead of timestamp+noise. The counter is
   * server-side state, so `generateDefault` leaves the value empty and the
   * host allocates it (modules/entries/sequence.ts) — which is also why a
   * client rendering a new-entry form shows the field blank until saved,
   * exactly as legacy did ("increment performed on server only").
   */
  sequence: z.boolean().optional().catch(undefined),
  /** First number handed out (default 1). */
  start: z.number().optional().catch(undefined),
  /** Zero-pad the number to this many digits: 3 → "007". */
  pad: z.number().optional().catch(undefined),
  /** Each parent record numbers its sub-records from 1 (legacy default scope). */
  perParent: z.boolean().optional().catch(undefined),
  /**
   * Render a CODE128 barcode under the identifier (legacy showed one by
   * default with opts.nobar to hide it; here it is opt-in, since existing
   * fields have always rendered plain text).
   */
  barcode: z.boolean().optional().catch(undefined),
});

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
      // Sequential fields are allocated by the host against the counter
      // table; filling a random value here would mask that.
      if (config.sequence === true) return null;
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
