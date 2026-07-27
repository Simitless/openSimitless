import {
  definePlugin,
  invalid,
  valid,
  type FieldConfig,
  type FieldTypePlugin,
  type FieldValue,
} from "@simitless/plugin-sdk";

export interface SelectConfig extends FieldConfig {
  options?: string[];
}

/**
 * Legacy simitless-pro had many select widgets (valueselect, dropdownselect,
 * buttonselect, namedselect, …) over the same stored shape: one string from
 * a configured options list. We port the two most used as distinct kinds.
 */
function selectKind(kind: string, name: string): FieldTypePlugin {
  return {
    kind,
    name,
    operators: ["eq", "neq", "empty", "notEmpty"],
    validate(value: FieldValue, config: SelectConfig) {
      if (typeof value !== "string") return invalid("expected a string");
      const options = config.options ?? [];
      if (!options.includes(value))
        return invalid(
          options.length > 0 ? "not one of the configured options" : "no options configured",
        );
      return valid;
    },
    deserialize(raw, config: SelectConfig) {
      const text = String(raw ?? "").trim();
      return (config.options ?? []).includes(text) ? text : null;
    },
    toText(value) {
      return typeof value === "string" ? value : "";
    },
  };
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

function namedKind(kind: string, name: string, multiple: boolean): FieldTypePlugin {
  return {
    kind,
    name,
    operators: multiple ? ["contains", "empty", "notEmpty"] : ["eq", "neq", "empty", "notEmpty"],
    validate(value: FieldValue, config: SelectConfig) {
      const values = namedOptions(config).map((option) => option.value);
      if (values.length === 0) return invalid("no options configured");
      const items = multiple ? value : [value];
      if (multiple && !Array.isArray(value)) return invalid("expected a list");
      if (!(items as unknown[]).every((item) => typeof item === "string" && values.includes(item)))
        return invalid("not one of the configured options");
      return valid;
    },
    deserialize(raw, config: SelectConfig) {
      const values = namedOptions(config).map((option) => option.value);
      if (multiple)
        return String(raw ?? "")
          .split(/[,;]/)
          .map((item) => item.trim())
          .filter((item) => values.includes(item));
      const text = String(raw ?? "").trim();
      return values.includes(text) ? text : null;
    },
    toText(value, config: SelectConfig) {
      const options = namedOptions(config);
      const labelOf = (item: unknown) =>
        options.find((option) => option.value === item)?.label ?? String(item ?? "");
      return Array.isArray(value) ? value.map(labelOf).join(", ") : labelOf(value);
    },
  };
}

/** Index into the options list stored as a number (legacy indexselect). */
const indexselect: FieldTypePlugin = {
  kind: "indexselect",
  name: "Index select",
  operators: ["eq", "neq", "gt", "gte", "lt", "lte", "empty", "notEmpty"],
  validate(value: FieldValue, config: SelectConfig) {
    const options = config.options ?? [];
    if (typeof value !== "number" || !Number.isInteger(value))
      return invalid("expected an option index");
    if (value < 0 || value >= options.length) return invalid("index out of range");
    return valid;
  },
  deserialize(raw, config: SelectConfig) {
    const options = config.options ?? [];
    const byLabel = options.indexOf(String(raw ?? "").trim());
    if (byLabel !== -1) return byLabel;
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed >= 0 && parsed < options.length ? parsed : null;
  },
  toText(value, config: SelectConfig) {
    return typeof value === "number" ? ((config.options ?? [])[value] ?? "") : "";
  },
};

/** Free text with suggestions (legacy valuesuggest): any string allowed. */
const valuesuggest: FieldTypePlugin = {
  kind: "valuesuggest",
  name: "Text with suggestions",
  operators: ["eq", "neq", "contains", "empty", "notEmpty"],
  validate(value: FieldValue) {
    return typeof value === "string" ? valid : invalid("expected a string");
  },
  deserialize(raw) {
    return raw == null ? "" : String(raw);
  },
  toText(value) {
    return typeof value === "string" ? value : "";
  },
};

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
