import { defineFieldType, definePlugin, invalid, valid } from "@simitless/plugin-sdk";
import { z } from "zod";

/** B30 (legacy opts.icon): the ten glyphs legacy's rating offered, as unicode. */
export const RATING_ICONS = {
  star: "★",
  heart: "♥",
  bell: "🔔",
  bookmark: "🔖",
  circle: "●",
  comment: "💬",
  envelope: "✉",
  map: "🗺",
  plane: "➤",
  flag: "⚑",
} as const;

const config = z.object({
  max: z.number().optional(),
  icon: z
    .enum(Object.keys(RATING_ICONS) as [string, ...string[]])
    .optional()
    .catch(undefined),
});

export type RatingConfig = z.infer<typeof config>;

export default definePlugin({
  name: "@simitless/field-rating",
  version: "0.1.0",
  fieldTypes: [
    defineFieldType({
      kind: "rating",
      name: "Rating",
      operators: ["eq", "neq", "gt", "gte", "lt", "lte", "empty", "notEmpty"],
      config,
      // Both the type and the refinement carry the message the old guard gave:
      // `typeof value !== "number" || !Number.isInteger(value)` was one check
      // with one message, and zod's default would split it into two voices.
      value: z
        .number({ error: "expected an integer rating" })
        .int({ error: "expected an integer rating" }),
      // The range depends on the config, so it is a rule rather than part of
      // the stored shape — lowering `max` must not blank existing ratings.
      validate(value, config) {
        const max = config.max ?? 5;
        return value < 0 || value > max ? invalid(`must be between 0 and ${max}`) : valid;
      },
      deserialize(raw) {
        const parsed = Number(raw);
        return Number.isInteger(parsed) ? parsed : null;
      },
      toText(value) {
        return `${value}`;
      },
    }),
  ],
});
