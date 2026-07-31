import { defineFieldType, definePlugin } from "@simitless/plugin-sdk";
import { z } from "zod";

function isValidUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export default definePlugin({
  name: "@simitless/field-url",
  version: "0.1.0",
  fieldTypes: [
    defineFieldType({
      kind: "url",
      name: "URL",
      operators: ["eq", "neq", "contains", "empty", "notEmpty"],
      config: z.object({}),
      value: z
        .string({ error: "expected a string" })
        .refine(isValidUrl, { error: "not a valid http(s) URL" }),
      deserialize(raw) {
        if (raw == null) return "";
        const text = String(raw).trim();
        return text && !/^https?:\/\//i.test(text) ? `https://${text}` : text;
      },
      toText(value) {
        return value;
      },
    }),
  ],
});
