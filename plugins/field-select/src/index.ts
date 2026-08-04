import { defineFieldType, definePlugin, invalid, valid } from "@simitless/plugin-sdk";
import { z } from "zod";

const config = z.object({
  options: z.array(z.string()).optional(),
  /** B30 (legacy opts.hideDefault): don't mark the default option in inputs. */
  hideDefault: z.boolean().optional().catch(undefined),
});

export type SelectConfig = z.infer<typeof config>;

/**
 * Where the options list is checked, and why it is not in the value schema.
 *
 * Every kind here constrains its value to a list the maker configures, which
 * looks like the config-derived form of DESIGN-FIELD-TYPES.md §3b —
 * `value: (config) => z.enum(config.options)`. It is not, and the reason is
 * the same one that keeps `maxLength` out of `field-text`'s schema: the value
 * schema is what **every** hook parses against, so an option removed from the
 * list would blank every stored value that used it — on export, on search, on
 * every read — instead of merely failing the next write.
 *
 * So the split is: the schema says what the kind *stores* (a string, a list of
 * strings, an index), and membership of a maker-editable list is a rule in
 * `validate`. The config-derived form still earns its keep here for the thing
 * it is actually for — `multinamedselect` stores a list where `namedselect`
 * stores one value — but that is decided by the kind, not by config.
 */

/**
 * Legacy simitless-pro had many select widgets (valueselect, dropdownselect,
 * buttonselect, namedselect, …) over the same stored shape: one string from
 * a configured options list. We port the two most used as distinct kinds.
 */
function selectKind(kind: string, name: string) {
  return defineFieldType({
    kind,
    name,
    operators: ["eq", "neq", "empty", "notEmpty"],
    config,
    value: z.string({ error: "expected a string" }),
    validate(value, config) {
      const options = config.options ?? [];
      return options.includes(value)
        ? valid
        : invalid(
            options.length > 0 ? "not one of the configured options" : "no options configured",
          );
    },
    deserialize(raw, config) {
      const text = String(raw ?? "").trim();
      return (config.options ?? []).includes(text) ? text : null;
    },
    toText(value) {
      return value;
    },
  });
}

/** Named options: config.options entries are "value | label" lines. */
export interface NamedOption {
  value: string;
  label: string;
}

export function namedOptions(config: SelectConfig): NamedOption[] {
  return (config.options ?? []).map((line) => {
    const [value, label] = line.split("|").map((part) => part.trim());
    return { value: value ?? "", label: label || value || "" };
  });
}

function namedKind(kind: string, name: string, multiple: boolean) {
  return defineFieldType({
    kind,
    name,
    operators: multiple ? ["contains", "empty", "notEmpty"] : ["eq", "neq", "empty", "notEmpty"],
    config,
    value: multiple
      ? z.array(z.string({ error: "not one of the configured options" }), {
          error: "expected a list",
        })
      : z.string({ error: "not one of the configured options" }),
    validate(value, config) {
      const values = namedOptions(config).map((option) => option.value);
      if (values.length === 0) return invalid("no options configured");
      const items = Array.isArray(value) ? value : [value];
      return items.every((item) => values.includes(item))
        ? valid
        : invalid("not one of the configured options");
    },
    deserialize(raw, config) {
      const values = namedOptions(config).map((option) => option.value);
      if (multiple)
        return String(raw ?? "")
          .split(/[,;]/)
          .map((item) => item.trim())
          .filter((item) => values.includes(item));
      const text = String(raw ?? "").trim();
      return values.includes(text) ? text : null;
    },
    toText(value, config) {
      const options = namedOptions(config);
      const labelOf = (item: string) =>
        options.find((option) => option.value === item)?.label ?? item;
      return Array.isArray(value) ? value.map(labelOf).join(", ") : labelOf(value);
    },
  });
}

/** Index into the options list stored as a number (legacy indexselect). */
const indexselect = defineFieldType({
  kind: "indexselect",
  name: "Index select",
  operators: ["eq", "neq", "gt", "gte", "lt", "lte", "empty", "notEmpty"],
  config,
  value: z.number({ error: "expected an option index" }).int({ error: "expected an option index" }),
  // The range depends on how many options are configured, so removing one must
  // not blank the rows that pointed past it.
  validate(value, config) {
    const options = config.options ?? [];
    return value < 0 || value >= options.length ? invalid("index out of range") : valid;
  },
  deserialize(raw, config) {
    const options = config.options ?? [];
    const byLabel = options.indexOf(String(raw ?? "").trim());
    if (byLabel !== -1) return byLabel;
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed >= 0 && parsed < options.length ? parsed : null;
  },
  toText(value, config) {
    return (config.options ?? [])[value] ?? "";
  },
});

/**
 * Free text with suggestions (legacy valuesuggest): any string allowed.
 *
 * It shares the `options` key but — alone among the kinds here — does not
 * constrain its value by it: the list is a suggestion the client offers, and
 * every string is valid regardless. So a malformed list must not fail the
 * field. `.catch` degrades it to "no suggestions", where the shared strict
 * schema would reject the config and with it every write to a field that was
 * working perfectly well. Rejecting an unreadable config is right exactly
 * when the config decides whether the value is valid.
 */
const valuesuggest = defineFieldType({
  kind: "valuesuggest",
  name: "Text with suggestions",
  operators: ["eq", "neq", "contains", "empty", "notEmpty"],
  config: z.object({ options: z.array(z.string()).optional().catch(undefined) }),
  value: z.string({ error: "expected a string" }),
  deserialize(raw) {
    return raw == null ? "" : String(raw);
  },
  toText(value) {
    return value;
  },
});

export default definePlugin({
  name: "@simitless/field-select",
  version: "0.1.0",
  fieldTypes: [
    selectKind("dropdownselect", "Dropdown select"),
    selectKind("valueselect", "Value select"),
    selectKind("buttonselect", "Button select"),
    selectKind("carouselselect", "Carousel select"),
    namedKind("namedselect", "Named select", false),
    namedKind("multinamedselect", "Named multi-select", true),
    indexselect,
    valuesuggest,
  ],
});
