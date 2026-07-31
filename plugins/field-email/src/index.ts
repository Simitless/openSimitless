import { defineFieldType, definePlugin } from "@simitless/plugin-sdk";
import { z } from "zod";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default definePlugin({
  name: "@simitless/field-email",
  version: "0.1.0",
  fieldTypes: [
    defineFieldType({
      kind: "email",
      name: "Email",
      operators: ["eq", "neq", "contains", "empty", "notEmpty"],
      config: z.object({}),
      // The shape of an address is what this kind stores, so it belongs in the
      // declaration rather than in a hook that repeats the type check first.
      value: z
        .string({ error: "expected a string" })
        .regex(EMAIL_RE, { error: "not a valid email address" }),
      deserialize(raw) {
        return raw == null ? "" : String(raw).trim();
      },
      toText(value) {
        return value;
      },
    }),
  ],
});
