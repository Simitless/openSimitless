import {
  definePlugin,
  invalid,
  valid,
  type FieldConfig,
  type FieldValue,
} from "@simitless/plugin-sdk";

interface TextConfig extends FieldConfig {
  minLength?: number;
  maxLength?: number;
  /** Value transform applied on save (legacy transforms). */
  transform?: "uppercase" | "lowercase" | "capitalize" | "trim" | "slug";
}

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

export default definePlugin({
  name: "@simitless/field-text",
  version: "0.1.0",
  fieldTypes: [
    {
      kind: "text",
      name: "Text",
      operators: ["eq", "neq", "contains", "empty", "notEmpty"],
      validate(value: FieldValue, config: TextConfig) {
        if (typeof value !== "string") return invalid("expected a string");
        if (config.minLength !== undefined && value.length < config.minLength)
          return invalid(`must be at least ${config.minLength} characters`);
        if (config.maxLength !== undefined && value.length > config.maxLength)
          return invalid(`must be at most ${config.maxLength} characters`);
        return valid;
      },
      deserialize(raw) {
        return raw == null ? "" : String(raw);
      },
      normalize(value: FieldValue, config: TextConfig) {
        return typeof value === "string" ? applyTransform(value, config.transform) : value;
      },
      toText(value) {
        return typeof value === "string" ? value : "";
      },
    },
    {
      // Legacy `tel` — a phone number. Loose validation on purpose: formats
      // vary worldwide; only obviously non-phone input is refused.
      kind: "tel",
      name: "Phone",
      operators: ["eq", "neq", "contains", "empty", "notEmpty"],
      validate(value: FieldValue) {
        if (typeof value !== "string") return invalid("expected a string");
        if (value !== "" && !/^[+0-9][0-9 ().\/-]{1,29}$/.test(value))
          return invalid("not a valid phone number");
        return valid;
      },
      deserialize(raw) {
        return raw == null ? "" : String(raw).trim();
      },
      toText(value) {
        return typeof value === "string" ? value : "";
      },
    },
    {
      // Legacy `parcel` — a package tracking reference (carrier code).
      kind: "parcel",
      name: "Parcel tracking",
      operators: ["eq", "neq", "contains", "empty", "notEmpty"],
      validate(value: FieldValue) {
        if (typeof value !== "string") return invalid("expected a string");
        return valid;
      },
      deserialize(raw) {
        return raw == null ? "" : String(raw).trim().toUpperCase();
      },
      toText(value) {
        return typeof value === "string" ? value : "";
      },
    },
    {
      // Legacy `password` — a stored secret shown masked everywhere. The value
      // itself is kept (records legitimately hold e.g. a device passcode), but
      // toText masks it so labels, search refs and exports never spell it out.
      kind: "password",
      name: "Password",
      operators: ["empty", "notEmpty"],
      validate(value: FieldValue) {
        if (typeof value !== "string") return invalid("expected a string");
        return valid;
      },
      deserialize(raw) {
        return raw == null ? "" : String(raw);
      },
      toText(value) {
        return typeof value === "string" && value !== "" ? "••••••" : "";
      },
    },
  ],
});
