import type { FieldConfig } from "@simitless/plugin-sdk";
import {
  defineClientPlugin,
  type FieldConfigEditorProps,
  type FieldTypeClientPlugin,
  HelpTip,
  useAutofocusRef,
} from "@simitless/plugin-sdk/client";

function optionsOf(config: FieldConfig): string[] {
  return Array.isArray(config.options) ? (config.options as string[]) : [];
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

function OptionsEditor({ config, onChange }: FieldConfigEditorProps) {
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
    </div>
  );
}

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
  if (rows.length === 0) return <span className="text-xs text-gray-400">no values</span>;
  const peak = rows[0]![1];
  return (
    <div className="space-y-0.5 text-xs">
      <p className="text-gray-400">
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
    Cell: ({ value }) => <span>{typeof value === "string" ? value : ""}</span>,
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
          {optionsOf(config).map((option) => (
            <button
              key={option}
              type="button"
              className={`rounded-full border px-2 py-0.5 text-sm ${
                value === option ? "border-blue-600 bg-blue-600 text-white" : "hover:bg-gray-50"
              }`}
              title={option === mark ? "default" : undefined}
              onClick={() => onChange(value === option ? null : option)}
            >
              {option}
              {option === mark && <span className="ml-0.5 opacity-60">°</span>}
            </button>
          ))}
        </span>
      );
    },
    Cell: ({ value }) =>
      typeof value === "string" && value ? (
        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-sm">{value}</span>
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
    Cell: ({ value }) => <span>{typeof value === "string" ? value : ""}</span>,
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
    <span>
      {namedOptionsOf(config).find((option) => option.value === value)?.label ??
        (typeof value === "string" ? value : "")}
    </span>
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
                active ? "border-blue-600 bg-blue-600 text-white" : "hover:bg-gray-50"
              }`}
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
          <span key={item} className="rounded-full bg-gray-100 px-2 py-0.5 text-sm">
            {options.find((option) => option.value === item)?.label ?? item}
          </span>
        ))}
      </span>
    );
  },
};

const indexselect: FieldTypeClientPlugin = {
  kind: "indexselect",
  ConfigEditor: OptionsEditor,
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
    <span>{typeof value === "number" ? (optionsOf(config)[value] ?? "") : ""}</span>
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
  Cell: ({ value }) => <span>{typeof value === "string" ? value : ""}</span>,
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
