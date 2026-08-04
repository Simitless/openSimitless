import { defineFieldType, definePlugin } from "@simitless/plugin-sdk";
import { z } from "zod";

/**
 * Legacy simitless-pro exposed several boolean widgets (checkbox, toggle,
 * checkicon) over the same stored shape. We port checkbox and toggle as
 * distinct kinds sharing one implementation.
 */
function booleanKind(kind: string, name: string) {
  return defineFieldType({
    kind,
    name,
    operators: ["eq", "empty", "notEmpty"],
    // B30 (legacy opts.valTrue/valFalse): what each state is *called* — "Paid"
    // / "Outstanding" beats a bare tick in tables, exports and search alike.
    config: z.object({
      trueLabel: z.string().optional().catch(undefined),
      falseLabel: z.string().optional().catch(undefined),
    }),
    value: z.boolean({ error: "expected a boolean" }),
    deserialize(raw) {
      if (typeof raw === "boolean") return raw;
      const text = String(raw ?? "")
        .trim()
        .toLowerCase();
      if (["true", "yes", "1", "y", "oui"].includes(text)) return true;
      if (["false", "no", "0", "n", "non"].includes(text)) return false;
      return null;
    },
    // The value is a boolean by the time this runs, so the third arm the old
    // version needed for "neither true nor false" is the adapter's job now.
    toText(value, config) {
      return value ? (config.trueLabel ?? "yes") : (config.falseLabel ?? "no");
    },
  });
}

export default definePlugin({
  name: "@simitless/field-boolean",
  version: "0.1.0",
  fieldTypes: [
    booleanKind("checkbox", "Checkbox"),
    booleanKind("toggle", "Toggle"),
    booleanKind("checkicon", "Check icon"),
  ],
});
