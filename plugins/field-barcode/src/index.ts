import { defineFieldType, definePlugin, invalid, valid } from "@simitless/plugin-sdk";
import { z } from "zod";

/** Barcode content stored as a plain string (legacy tools/barcode, CODE128). */
export default definePlugin({
  name: "@simitless/field-barcode",
  version: "0.1.0",
  fieldTypes: [
    defineFieldType({
      kind: "barcode",
      name: "Barcode",
      operators: ["eq", "neq", "contains", "empty", "notEmpty"],
      config: z.object({}),
      value: z.string({ error: "expected a string" }),
      // A length limit refuses a write; it does not un-store what is already
      // there. See the same note in field-textblock.
      validate(value) {
        return value.length > 128 ? invalid("at most 128 characters") : valid;
      },
      deserialize(raw) {
        return raw == null ? "" : String(raw).trim();
      },
      toText(value) {
        return value;
      },
    }),
  ],
});
