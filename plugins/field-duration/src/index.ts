import { definePlugin, invalid, valid, type FieldValue } from "@simitless/plugin-sdk";

/** Durations are stored as a number of seconds. */
export default definePlugin({
  name: "@simitless/field-duration",
  version: "0.1.0",
  fieldTypes: [
    {
      kind: "duration",
      name: "Duration",
      operators: ["eq", "neq", "gt", "gte", "lt", "lte", "between", "empty", "notEmpty"],
      validate(value: FieldValue) {
        if (typeof value !== "number" || !Number.isFinite(value))
          return invalid("expected a number of seconds");
        if (value < 0) return invalid("must not be negative");
        return valid;
      },
      deserialize(raw) {
        if (typeof raw === "number") return raw;
        // Accept "HH:MM", "HH:MM:SS" or plain seconds.
        const text = String(raw ?? "").trim();
        const clock = text.match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
        if (clock)
          return (
            Number(clock[1]) * 3600 + Number(clock[2]) * 60 + Number(clock[3] ?? 0)
          );
        const seconds = Number(text);
        return Number.isFinite(seconds) ? seconds : null;
      },
      toText(value) {
        if (typeof value !== "number") return "";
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
    },
  ],
});
