import { defineFieldType, definePlugin, invalid, valid } from "@simitless/plugin-sdk";
import { z } from "zod";

const POSTAL_RE = /^[A-Za-z0-9][A-Za-z0-9 -]{1,10}$/;

export default definePlugin({
  name: "@simitless/field-postal",
  version: "0.1.0",
  fieldTypes: [
    defineFieldType({
      kind: "postal",
      name: "Postal code",
      operators: ["eq", "neq", "contains", "empty", "notEmpty"],
      config: z.object({}),
      // The shape check stays a *rule* rather than joining the schema, and
      // that is not a style choice: `normalize` exists here to turn " ab1 "
      // into "AB1", and every hook parses against the value schema before it
      // runs. A schema strict enough to reject the untrimmed input would stop
      // the normalizer whose job is to fix it — the write would then fail
      // validation for a value the plugin was perfectly able to accept.
      //
      // The rule this leaves for the rest of the migration: a refinement
      // belongs in the value schema unless `normalize` is what makes it true.
      value: z.string({ error: "expected a string" }),
      validate(value) {
        return POSTAL_RE.test(value) ? valid : invalid("not a valid postal code");
      },
      normalize(value) {
        return value.trim().toUpperCase();
      },
      deserialize(raw) {
        return raw == null ? "" : String(raw).trim().toUpperCase();
      },
      toText(value) {
        return value;
      },
    }),
  ],
});
