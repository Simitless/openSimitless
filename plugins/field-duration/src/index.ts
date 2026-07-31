import { defineFieldType, definePlugin, invalid, valid } from "@simitless/plugin-sdk";
import { z } from "zod";

/** Durations are stored as a number of seconds. */
export default definePlugin({
  name: "@simitless/field-duration",
  version: "0.1.0",
  fieldTypes: [
    defineFieldType({
      kind: "duration",
      name: "Duration",
      operators: ["eq", "neq", "gt", "gte", "lt", "lte", "between", "empty", "notEmpty"],
      config: z.object({}),
      value: z
        .number({ error: "expected a number of seconds" })
        .finite({ error: "expected a number of seconds" }),
      // Not `.nonnegative()` on the schema: a stored negative duration should
      // still render in an export rather than be blanked by `toText`, and this
      // is the rule that refuses the write.
      validate(value) {
        return value < 0 ? invalid("must not be negative") : valid;
      },
      deserialize(raw) {
        if (typeof raw === "number") return raw;
        // Accept "HH:MM", "HH:MM:SS" or plain seconds.
        const text = String(raw ?? "").trim();
        const clock = text.match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
        if (clock) return Number(clock[1]) * 3600 + Number(clock[2]) * 60 + Number(clock[3] ?? 0);
        const seconds = Number(text);
        return Number.isFinite(seconds) ? seconds : null;
      },
      toText(value) {
        const hours = Math.floor(value / 3600);
        const minutes = Math.floor((value % 3600) / 60);
        const seconds = Math.round(value % 60);
        return [
          hours > 0 ? `${hours}h` : "",
          minutes > 0 ? `${minutes}m` : "",
          seconds > 0 || value === 0 ? `${seconds}s` : "",
        ]
          .filter(Boolean)
          .join(" ");
      },
    }),
  ],
});
