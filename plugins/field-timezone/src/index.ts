import { defineFieldType, definePlugin } from "@simitless/plugin-sdk";
import { z } from "zod";

export function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export default definePlugin({
  name: "@simitless/field-timezone",
  version: "0.1.0",
  fieldTypes: [
    defineFieldType({
      kind: "timezone",
      name: "Time zone",
      operators: ["eq", "neq", "empty", "notEmpty"],
      config: z.object({}),
      value: z
        .string({ error: "expected a string" })
        .refine(isValidTimeZone, { error: "not a valid IANA time zone" }),
      deserialize(raw) {
        const text = String(raw ?? "").trim();
        return isValidTimeZone(text) ? text : null;
      },
      toText(value) {
        return value;
      },
    }),
  ],
});
