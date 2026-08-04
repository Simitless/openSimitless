import { defineFieldType, definePlugin, invalid, valid } from "@simitless/plugin-sdk";
import { z } from "zod";

/**
 * The first plugin declared with `defineFieldType` (DESIGN-FIELD-TYPES.md §3).
 *
 * What used to be here: a `NumberConfig extends FieldConfig` interface that
 * the platform could not check, a `typeof value !== "number" ||
 * !Number.isFinite(value)` guard opening `validate`, and `config.min` typed
 * only because the interface said so. The schemas below say the same things
 * where the platform can act on them — so the guard is gone, the config is
 * checked rather than asserted, and `value` arrives as a `number`.
 */

const config = z.object({
  min: z.number().optional(),
  max: z.number().optional(),
  integer: z.boolean().optional(),
  /** Value transform applied on save (legacy transforms). */
  transform: z.enum(["round", "floor", "ceil", "abs"]).optional(),
  /** Decimal places for the round transform. */
  precision: z.number().optional(),
  /** B30 (legacy opts.step): input arrow granularity — 0.5, 25, … */
  step: z.number().optional().catch(undefined),
});

type NumberConfig = z.infer<typeof config>;

function applyTransform(value: number, config: NumberConfig): number {
  switch (config.transform) {
    case "round": {
      const factor = 10 ** (config.precision ?? 0);
      return Math.round(value * factor) / factor;
    }
    case "floor":
      return Math.floor(value);
    case "ceil":
      return Math.ceil(value);
    case "abs":
      return Math.abs(value);
    default:
      return value;
  }
}

export default definePlugin({
  name: "@simitless/field-number",
  version: "0.1.0",
  fieldTypes: [
    defineFieldType({
      kind: "number",
      name: "Number",
      operators: ["eq", "neq", "gt", "gte", "lt", "lte", "between", "empty", "notEmpty"],
      config,
      // `.finite()` carries what the old guard checked by hand. Both messages
      // are set so a maker reads the same words as before the migration —
      // zod's default would have said "Invalid input: expected number,
      // received string", which is true but is not what this field used to
      // say.
      value: z
        .number({ error: "expected a finite number" })
        .finite({ error: "expected a finite number" }),
      validate(value, config) {
        if (config.integer && !Number.isInteger(value)) return invalid("expected an integer");
        if (config.min !== undefined && value < config.min)
          return invalid(`must be >= ${config.min}`);
        if (config.max !== undefined && value > config.max)
          return invalid(`must be <= ${config.max}`);
        return valid;
      },
      deserialize(raw) {
        if (typeof raw === "number") return raw;
        const parsed = Number(String(raw).replace(",", "."));
        return Number.isFinite(parsed) ? parsed : null;
      },
      // No `typeof value === "number" && Number.isFinite(value)` here either:
      // the adapter hands back an unparseable value untouched, because that is
      // validate's error to report rather than normalize's to swallow.
      normalize(value, config) {
        return applyTransform(value, config);
      },
      toText(value) {
        return String(value);
      },
    }),
  ],
});
