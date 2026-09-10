import type { FieldConfig } from "@simitless/plugin-sdk";
import {
  contrastOf,
  defineClientPlugin,
  type FieldConfigEditorProps,
  type FieldTypeClientPlugin,
  HelpTip,
  optionColorsOf,
  useAutofocusRef,
} from "@simitless/plugin-sdk/client";

function optionsOf(config: FieldConfig): string[] {
  return Array.isArray(config.options) ? (config.options as string[]) : [];
}

/**
 * B15 `displc`, second half — a colour per option.
 *
 * A record's display colour was only readable off a dedicated colour field,
 * which nobody maintains by hand. What people actually colour records by is
 * their status, and legacy put a colour picker beside each option for exactly
 * that. The palette is a `{ storedValue: "#rrggbb" }` map, deliberately
 * *beside* `options` rather than encoded into the option lines: `namedselect`
 * already reads those as `value | label`, and a third delimiter is how a
 * label ends up with a colour in it.
 *
 * The key is the value the record STORES, which is the option string for most
 * kinds and the index for `indexselect` — so `fieldValueColor` in the SDK can
 * resolve a record's colour without knowing anything about select fields.
 */
function colorFor(config: FieldConfig, value: unknown): string | undefined {
  if (typeof value !== "string" && typeof value !== "number") return undefined;
  return optionColorsOf(config)[String(value)];
}

/**
 * A pill in a button-style picker. A chosen option wears its own colour;
 * an unchosen one only hints at it with a border, so the picked one still
 * reads as picked in a row of eight bright pills.
 */
function optionButtonStyle(
  color: string | undefined,
  chosen: boolean,
): Record<string, string> | undefined {
  if (!color) return undefined;
  return chosen ? { ...chipStyle(color), borderColor: color } : { borderColor: color };
}

/** Chip styling for a value that has a colour; nothing when it has none. */
function chipStyle(
  color: string | undefined,
): { backgroundColor: string; color: string } | undefined {
  return color ? { backgroundColor: color, color: contrastOf(color) } : undefined;
}

/**
 * One value, drawn as a chip when it has a colour and as plain text when it
 * does not — a field with no palette configured must look exactly as it did
 * before, rather than every select in the product growing a grey pill.
 */
function OptionChip({ label, color }: { label: unknown; color: string | undefined }) {
  const text = typeof label === "string" || typeof label === "number" ? String(label) : "";
  if (!text) return <span />;
  if (!color) return <span>{text}</span>;
  return (
    <span className="rounded-full px-2 py-0.5 text-sm" style={chipStyle(color)}>
      {text}
    </span>
  );
}

/** A swatch + clear button per option, shared by all three option editors. */
function OptionColors({
  config,
  onChange,
  options,
}: Pick<FieldConfigEditorProps, "config" | "onChange"> & {
  options: { key: string; label: string }[];
}) {
  if (options.length === 0) return null;
  const palette = optionColorsOf(config);
  const write = (key: string, color: string | undefined) => {
    const next = { ...palette };
    if (color) next[key] = color;
    else delete next[key];
    // An empty palette is removed rather than stored as `{}` — a config key
    // that exists but says nothing still travels through every export, diff
    // and config-history digest.
    const config2 = { ...config, optionColors: Object.keys(next).length > 0 ? next : undefined };
    if (config2.optionColors === undefined) delete config2.optionColors;
    onChange(config2);
  };
  return (
    <div className="space-y-1">
      <span className="flex items-center gap-1 text-gray-500 text-sm">
        Option colours
        <HelpTip label="Help about option colours">
          Tints this value wherever it is shown. Pick this field as the table’s “Record colour” to
          tint the whole record by it — a folder tile’s border, a card, a calendar event.
        </HelpTip>
      </span>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <span
            key={option.key}
            className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-sm"
            style={chipStyle(palette[option.key])}
          >
            <input
              type="color"
              className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
              aria-label={`Colour for ${option.label}`}
              value={palette[option.key] ?? "#cccccc"}
              onChange={(event) => write(option.key, event.target.value)}
            />
            <span className="max-w-32 truncate" title={option.label}>
              {option.label}
            </span>
            {palette[option.key] && (
              <button
                type="button"
                className="opacity-60 hover:opacity-100"
                title={`Clear the colour for ${option.label}`}
                onClick={() => write(option.key, undefined)}
              >
                ×
              </button>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * B30 (legacy hideDefault): the "(default)" marker on the configured default
 * option, and the toggle that suppresses it. Purely cosmetic — the default
 * still applies either way, exactly as in legacy.
 */
function defaultMarkOf(config: FieldConfig): string | null {
  if (config.hideDefault === true) return null;
  return typeof config.defaultValue === "string" && config.defaultValue !== ""
    ? String(config.defaultValue)
    : null;
}

/**
 * The plain-options editor. `keyOf` says what a chosen option STORES, which is
 * the option text for every kind here except `indexselect`, which stores the
 * position — the palette has to be keyed the same way or a colour would be
 * looked up under something no record ever holds.
 */
function optionsEditor(keyOf: (option: string, index: number) => string) {
  return function OptionsEditor({ config, onChange }: FieldConfigEditorProps) {
    return (
      <div className="space-y-1">
        <label className="block text-sm">
          <span className="text-gray-500">Options (one per line)</span>
          <textarea
            className="mt-1 w-full rounded border px-2 py-1"
            rows={3}
            value={optionsOf(config).join("\n")}
            onChange={(event) =>
              onChange({
                ...config,
                options: event.target.value
                  .split("\n")
                  .map((option) => option.trim())
                  .filter(Boolean),
              })
            }
          />
        </label>
        <span className="flex items-center gap-1 text-sm">
          <label className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={config.hideDefault === true}
              onChange={(event) => {
                const next = { ...config, hideDefault: event.target.checked || undefined };
                if (next.hideDefault === undefined) delete next.hideDefault;
                onChange(next);
              }}
            />
            hide default marker
          </label>
          <HelpTip label="Help about the default marker">
            Don’t show the “(default)” marker next to the default option.
          </HelpTip>
        </span>
        <OptionColors
          config={config}
          onChange={onChange}
          options={optionsOf(config).map((option, index) => ({
            key: keyOf(option, index),
            label: option,
          }))}
        />
      </div>
    );
  };
}

const OptionsEditor = optionsEditor((option) => option);
const IndexOptionsEditor = optionsEditor((_option, index) => String(index));

/** Legacy distrib stats: count per value with proportional bars. */
export function DistributionStats({ values, total }: { values: unknown[]; total: number }) {
  const counts = new Map<string, number>();
  for (const value of values) {
    for (const item of Array.isArray(value) ? value : [value]) {
      const key = String(item ?? "");
      if (key !== "") counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  const rows = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  if (rows.length === 0)
    return <span className="text-xs text-gray-500 dark:text-gray-400">no values</span>;
  const peak = rows[0]![1];
  return (
    <div className="space-y-0.5 text-xs">
      <p className="text-gray-500 dark:text-gray-400">
        {values.length}/{total} filled
      </p>
      {rows.map(([label, count]) => (
        <div key={label} className="flex items-center gap-1">
          <span className="w-20 truncate" title={label}>
            {label}
          </span>
          <span className="h-2 rounded bg-blue-400" style={{ width: `${(count / peak) * 80}px` }} />
          <span className="tabular-nums text-gray-500">{count}</span>
        </div>
      ))}
    </div>
  );
}

function dropdown(kind: string): FieldTypeClientPlugin {
  return {
    kind,
    ConfigEditor: OptionsEditor,
    Stats: DistributionStats,
    Input: ({ value, onChange, config, autoFocus }) => {
      const mark = defaultMarkOf(config);
      return (
        <select
          className="rounded border px-2 py-1"
          ref={useAutofocusRef<HTMLSelectElement>(autoFocus)}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
        >
          <option value="">—</option>
          {optionsOf(config).map((option) => (
            <option key={option} value={option}>
              {option}
              {option === mark ? " (default)" : ""}
            </option>
          ))}
        </select>
      );
    },
    Cell: ({ value, config }) => <OptionChip label={value} color={colorFor(config, value)} />,
  };
}

function buttons(kind: string): FieldTypeClientPlugin {
  return {
    kind,
    ConfigEditor: OptionsEditor,
    Stats: DistributionStats,
    Input: ({ value, onChange, config }) => {
      const mark = defaultMarkOf(config);
      return (
        <span className="flex flex-wrap gap-1">
          {optionsOf(config).map((option) => {
            const color = colorFor(config, option);
            const chosen = value === option;
            return (
              <button
                key={option}
                type="button"
                className={`rounded-full border px-2 py-0.5 text-sm ${
                  chosen && !color
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "hover:bg-gray-50 dark:hover:bg-gray-800"
                }`}
                style={optionButtonStyle(color, chosen)}
                title={option === mark ? "default" : undefined}
                onClick={() => onChange(chosen ? null : option)}
              >
                {option}
                {option === mark && <span className="ml-0.5 opacity-60">°</span>}
              </button>
            );
          })}
        </span>
      );
    },
    Cell: ({ value, config }) =>
      typeof value === "string" && value ? (
        <span
          className="rounded-full px-2 py-0.5 text-sm"
          style={chipStyle(colorFor(config, value)) ?? { backgroundColor: "#f3f4f6" }}
        >
          {value}
        </span>
      ) : (
        <span />
      ),
  };
}

function namedOptionsOf(config: FieldConfig): { value: string; label: string }[] {
  return (Array.isArray(config.options) ? (config.options as string[]) : []).map((line) => {
    const [value, label] = line.split("|").map((part) => part.trim());
    return { value: value ?? "", label: label || value || "" };
  });
}

const NamedOptionsEditor = ({ config, onChange }: FieldConfigEditorProps) => (
  <div className="space-y-1">
    <label className="block text-sm">
      <span className="text-gray-500">Options — one per line, "value | label"</span>
      <textarea
        className="mt-1 w-full rounded border px-2 py-1"
        rows={3}
        value={(Array.isArray(config.options) ? (config.options as string[]) : []).join("\n")}
        onChange={(event) =>
          onChange({
            ...config,
            options: event.target.value
              .split("\n")
              .map((line) => line.trim())
              .filter(Boolean),
          })
        }
      />
    </label>
    <OptionColors
      config={config}
      onChange={onChange}
      // Keyed by the value, shown by the label: the record stores the former
      // and the person configuring reads the latter.
      options={namedOptionsOf(config).map((option) => ({
        key: option.value,
        label: option.label,
      }))}
    />
  </div>
);

function carousel(kind: string): FieldTypeClientPlugin {
  return {
    kind,
    ConfigEditor: OptionsEditor,
    Input: ({ value, onChange, config }) => {
      const options = optionsOf(config);
      const index = typeof value === "string" ? options.indexOf(value) : -1;
      const shift = (delta: number) => {
        if (options.length === 0) return;
        const next = (index + delta + options.length + (index === -1 ? 1 : 0)) % options.length;
        onChange(options[next] ?? null);
      };
      return (
        <span className="flex items-center gap-1 text-sm">
          <button type="button" className="rounded border px-2 py-0.5" onClick={() => shift(-1)}>
            ‹
          </button>
          <span className="min-w-20 text-center">{typeof value === "string" ? value : "—"}</span>
          <button type="button" className="rounded border px-2 py-0.5" onClick={() => shift(1)}>
            ›
          </button>
        </span>
      );
    },
    Cell: ({ value, config }) => <OptionChip label={value} color={colorFor(config, value)} />,
  };
}

const namedselect: FieldTypeClientPlugin = {
  kind: "namedselect",
  ConfigEditor: NamedOptionsEditor,
  Input: ({ value, onChange, config, autoFocus }) => (
    <select
      className="rounded border px-2 py-1"
      ref={useAutofocusRef<HTMLSelectElement>(autoFocus)}
      value={typeof value === "string" ? value : ""}
      onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
    >
      <option value="">—</option>
      {namedOptionsOf(config).map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  ),
  Cell: ({ value, config }) => (
    <OptionChip
      label={
        namedOptionsOf(config).find((option) => option.value === value)?.label ??
        (typeof value === "string" ? value : "")
      }
      // Keyed by the stored VALUE, not the label it happens to show: two
      // options may share a label, and only the value is what a record holds.
      color={colorFor(config, value)}
    />
  ),
};

const multinamedselect: FieldTypeClientPlugin = {
  kind: "multinamedselect",
  ConfigEditor: NamedOptionsEditor,
  Input: ({ value, onChange, config }) => {
    const selected = Array.isArray(value) ? (value as string[]) : [];
    return (
      <span className="flex flex-wrap gap-1">
        {namedOptionsOf(config).map((option) => {
          const active = selected.includes(option.value);
          return (
            <button
              key={option.value}
              type="button"
              className={`rounded-full border px-2 py-0.5 text-sm ${
                active && !colorFor(config, option.value)
                  ? "border-blue-600 bg-blue-600 text-white"
                  : "hover:bg-gray-50 dark:hover:bg-gray-800"
              }`}
              style={optionButtonStyle(colorFor(config, option.value), active)}
              onClick={() => {
                const next = active
                  ? selected.filter((item) => item !== option.value)
                  : [...selected, option.value];
                onChange(next.length > 0 ? next : null);
              }}
            >
              {option.label}
            </button>
          );
        })}
      </span>
    );
  },
  Cell: ({ value, config }) => {
    const options = namedOptionsOf(config);
    const items = Array.isArray(value) ? (value as string[]) : [];
    return (
      <span className="flex flex-wrap gap-1">
        {items.map((item) => (
          <span
            key={item}
            className="rounded-full px-2 py-0.5 text-sm"
            style={chipStyle(colorFor(config, item)) ?? { backgroundColor: "#f3f4f6" }}
          >
            {options.find((option) => option.value === item)?.label ?? item}
          </span>
        ))}
      </span>
    );
  },
};

const indexselect: FieldTypeClientPlugin = {
  kind: "indexselect",
  // Its records store the position, so its palette is keyed by position too.
  ConfigEditor: IndexOptionsEditor,
  Input: ({ value, onChange, config, autoFocus }) => (
    <select
      className="rounded border px-2 py-1"
      ref={useAutofocusRef<HTMLSelectElement>(autoFocus)}
      value={typeof value === "number" ? String(value) : ""}
      onChange={(event) => onChange(event.target.value === "" ? null : Number(event.target.value))}
    >
      <option value="">—</option>
      {optionsOf(config).map((option, index) => (
        <option key={index} value={index}>
          {index}. {option}
        </option>
      ))}
    </select>
  ),
  Cell: ({ value, config }) => (
    <OptionChip
      label={typeof value === "number" ? (optionsOf(config)[value] ?? "") : ""}
      color={colorFor(config, value)}
    />
  ),
};

const valuesuggest: FieldTypeClientPlugin = {
  kind: "valuesuggest",
  ConfigEditor: OptionsEditor,
  Input: ({ value, onChange, config, autoFocus }) => {
    const listId = `suggest-${optionsOf(config).join("").length}-${optionsOf(config).length}`;
    const inputRef = useAutofocusRef<HTMLInputElement>(autoFocus);
    return (
      <>
        <input
          className="w-full rounded border px-2 py-1"
          type="text"
          list={listId}
          ref={inputRef}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
        />
        <datalist id={listId}>
          {optionsOf(config).map((option) => (
            <option key={option} value={option} />
          ))}
        </datalist>
      </>
    );
  },
  // A typed-in value that matches no suggestion simply has no colour, which
  // is the whole point of a suggest field: the list is a hint, not a fence.
  Cell: ({ value, config }) => <OptionChip label={value} color={colorFor(config, value)} />,
};

export default defineClientPlugin({
  name: "@simitless/field-select",
  fieldTypes: [
    dropdown("dropdownselect"),
    buttons("valueselect"),
    buttons("buttonselect"),
    carousel("carouselselect"),
    namedselect,
    multinamedselect,
    indexselect,
    valuesuggest,
  ],
});
