import { definePlugin, invalid, valid, type FieldValue } from "@simitless/plugin-sdk";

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
    {
      kind: "voting",
      name: "Vote",
      operators: ["eq", "gt", "lt", "empty", "notEmpty"],
      validate(value: FieldValue) {
        if (value !== -1 && value !== 0 && value !== 1)
          return invalid("expected -1, 0 or 1");
        return valid;
      },
      deserialize(raw) {
        const parsed = Number(raw);
        return parsed === -1 || parsed === 0 || parsed === 1 ? parsed : null;
      },
      toText(value) {
        return value === 1 ? "up" : value === -1 ? "down" : value === 0 ? "neutral" : "";
      },
    },
    {
      kind: "cumulvote",
      name: "Cumulative votes",
      operators: ["eq", "neq", "gt", "gte", "lt", "lte", "between", "empty", "notEmpty"],
      validate(value: FieldValue) {
        if (typeof value !== "number" || !Number.isInteger(value))
          return invalid("expected an integer");
        return valid;
      },
      deserialize(raw) {
        const parsed = Number(raw);
        return Number.isInteger(parsed) ? parsed : null;
      },
      toText(value) {
        return typeof value === "number" ? String(value) : "";
      },
    },
  ],
});
