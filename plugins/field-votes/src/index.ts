import { defineFieldType, definePlugin } from "@simitless/plugin-sdk";
import { z } from "zod";

/**
 * Legacy voting fields. Simplification vs simitless-pro: legacy tracked
 * per-user votes in field metadata; here the field stores only the
 * aggregate. Per-user vote tracking returns with the presence/user-state
 * milestone (noted in MIGRATION.md).
 *  - voting:   a single stance, -1 | 0 | 1
 *  - cumulvote: an accumulated integer counter
 */
export default definePlugin({
  name: "@simitless/field-votes",
  version: "0.1.0",
  fieldTypes: [
    defineFieldType({
      kind: "voting",
      name: "Vote",
      operators: ["eq", "gt", "lt", "empty", "notEmpty"],
      config: z.object({}),
      // Three values, said once. The old `value !== -1 && value !== 0 &&
      // value !== 1` is the same statement written where nothing else can read
      // it.
      value: z.union([z.literal(-1), z.literal(0), z.literal(1)], {
        error: "expected -1, 0 or 1",
      }),
      deserialize(raw) {
        const parsed = Number(raw);
        return parsed === -1 || parsed === 0 || parsed === 1 ? parsed : null;
      },
      toText(value) {
        return value === 1 ? "up" : value === -1 ? "down" : "neutral";
      },
    }),
    defineFieldType({
      kind: "cumulvote",
      name: "Cumulative votes",
      operators: ["eq", "neq", "gt", "gte", "lt", "lte", "between", "empty", "notEmpty"],
      config: z.object({}),
      value: z.number({ error: "expected an integer" }).int({ error: "expected an integer" }),
      deserialize(raw) {
        const parsed = Number(raw);
        return Number.isInteger(parsed) ? parsed : null;
      },
      toText(value) {
        return String(value);
      },
    }),
  ],
});
