import { defineFieldType, definePlugin, invalid, valid } from "@simitless/plugin-sdk";
import { z } from "zod";

export default definePlugin({
  name: "@simitless/field-textblock",
  version: "0.1.0",
  fieldTypes: [
    defineFieldType({
      kind: "textblock",
      name: "Text block",
      operators: ["contains", "empty", "notEmpty"],
      config: z.object({
        maxLength: z.number().optional(),
        /** B30 (legacy opts.blockH): editor height in text rows (default 3). */
        rows: z.number().optional().catch(undefined),
      }),
      value: z.string({ error: "expected a string" }),
      // `maxLength` stays a write-path rule rather than joining the value
      // schema, and the distinction is deliberate: the schema says what this
      // kind *stores*, and every hook parses against it — so folding a config
      // bound in there would make `toText` blank an existing value the moment
      // a maker tightened the limit. A bound belongs where it can refuse a
      // write, not where it can erase a read.
      validate(value, config) {
        return config.maxLength !== undefined && value.length > config.maxLength
          ? invalid(`must be at most ${config.maxLength} characters`)
          : valid;
      },
      deserialize(raw) {
        return raw == null ? "" : String(raw);
      },
      toText(value) {
        return value;
      },
    }),
  ],
});
