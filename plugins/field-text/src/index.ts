import { defineFieldType, definePlugin, invalid, valid } from "@simitless/plugin-sdk";
import { z } from "zod";

const textConfig = z.object({
  minLength: z.number().optional(),
  maxLength: z.number().optional(),
  /** Value transform applied on save (legacy transforms). */
  transform: z.enum(["uppercase", "lowercase", "capitalize", "trim", "slug"]).optional(),
});

type TextConfig = z.infer<typeof textConfig>;

function applyTransform(value: string, transform: TextConfig["transform"]): string {
  switch (transform) {
    case "uppercase":
      return value.toUpperCase();
    case "lowercase":
      return value.toLowerCase();
    case "capitalize":
      return value.charAt(0).toUpperCase() + value.slice(1);
    case "trim":
      return value.trim();
    case "slug":
      return value
        .toLowerCase()
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
    default:
      return value;
  }
}

/** Every kind here stores a plain string; only the rules around it differ. */
const string = z.string({ error: "expected a string" });

export default definePlugin({
  name: "@simitless/field-text",
  version: "0.1.0",
  fieldTypes: [
    defineFieldType({
      kind: "text",
      name: "Text",
      operators: ["eq", "neq", "contains", "empty", "notEmpty"],
      config: textConfig,
      value: string,
      // Length bounds stay here rather than in the schema: the schema is what
      // every hook parses against, so a bound folded into it would blank an
      // existing value on read the moment a maker tightened it.
      validate(value, config) {
        if (config.minLength !== undefined && value.length < config.minLength)
          return invalid(`must be at least ${config.minLength} characters`);
        if (config.maxLength !== undefined && value.length > config.maxLength)
          return invalid(`must be at most ${config.maxLength} characters`);
        return valid;
      },
      deserialize(raw) {
        return raw == null ? "" : String(raw);
      },
      normalize(value, config) {
        return applyTransform(value, config.transform);
      },
      toText(value) {
        return value;
      },
    }),
    defineFieldType({
      // Legacy `tel` — a phone number. Loose validation on purpose: formats
      // vary worldwide; only obviously non-phone input is refused.
      kind: "tel",
      name: "Phone",
      operators: ["eq", "neq", "contains", "empty", "notEmpty"],
      config: z.object({}),
      // The empty string is allowed through, as it was before: an empty cell
      // is not a malformed phone number.
      value: string.refine((value) => value === "" || /^[+0-9][0-9 ().\/-]{1,29}$/.test(value), {
        error: "not a valid phone number",
      }),
      deserialize(raw) {
        return raw == null ? "" : String(raw).trim();
      },
      toText(value) {
        return value;
      },
    }),
    defineFieldType({
      // Legacy `parcel` — a package tracking reference (carrier code).
      kind: "parcel",
      name: "Parcel tracking",
      operators: ["eq", "neq", "contains", "empty", "notEmpty"],
      config: z.object({}),
      value: string,
      deserialize(raw) {
        return raw == null ? "" : String(raw).trim().toUpperCase();
      },
      toText(value) {
        return value;
      },
    }),
    defineFieldType({
      // Legacy `password` — a stored secret shown masked everywhere. The value
      // itself is kept (records legitimately hold e.g. a device passcode), but
      // toText masks it so labels, search refs and exports never spell it out.
      kind: "password",
      name: "Password",
      operators: ["empty", "notEmpty"],
      config: z.object({}),
      value: string,
      deserialize(raw) {
        return raw == null ? "" : String(raw);
      },
      toText(value) {
        return value !== "" ? "••••••" : "";
      },
    }),
  ],
});
