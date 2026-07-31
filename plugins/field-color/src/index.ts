import { defineFieldType, definePlugin } from "@simitless/plugin-sdk";
import { z } from "zod";

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

/** Stored as "#RRGGBB". */
export default definePlugin({
  name: "@simitless/field-color",
  version: "0.1.0",
  fieldTypes: [
    defineFieldType({
      kind: "color",
      name: "Color",
      operators: ["eq", "neq", "empty", "notEmpty"],
      config: z.object({}),
      value: z
        .string({ error: "expected a string" })
        .regex(HEX_RE, { error: "expected a #RRGGBB color" }),
      deserialize(raw) {
        const text = String(raw ?? "").trim();
        if (HEX_RE.test(text)) return text.toLowerCase();
        if (/^[0-9a-fA-F]{6}$/.test(text)) return `#${text.toLowerCase()}`;
        return null;
      },
      toText(value) {
        return value;
      },
    }),
  ],
});
