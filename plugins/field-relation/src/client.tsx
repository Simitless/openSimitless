import type { FieldConfig } from "@simitless/plugin-sdk";
import {
  defineClientPlugin,
  type EntryRef,
  type FieldConfigEditorProps,
  type FieldInputProps,
  type FieldTypeClientPlugin,
  HelpTip,
} from "@simitless/plugin-sdk/client";
import { useEffect, useId, useState } from "react";

function targetOf(config: FieldConfig): string {
  return typeof config.targetTypeId === "string" ? config.targetTypeId : "";
}

/**
 * ConfigEditor: pick the target table. The host passes available tables via
 * config._tables (injected by the schema designer) — falls back to a plain
 * id input when absent.
 */
function TargetEditor({ config, onChange }: FieldConfigEditorProps) {
  const tables = Array.isArray(config._tables)
    ? (config._tables as { id: string; name: string }[])
    : null;
  // Exactly one native control renders below (a <select> or a fallback
  // <input>, never both) — unlike the generic per-field Input widgets
  // elsewhere in the app, this genuinely is the single-control case a
  // <label htmlFor> is meant for. useId keeps it collision-safe if this
  // editor is ever shown more than once on a page.
  const id = useId();
  return (
    <span className="flex flex-wrap items-center gap-2 text-sm">
      <label className="text-gray-500" htmlFor={id}>
        Target table
      </label>
      {tables ? (
        <select
          id={id}
          className="rounded border px-2 py-1"
          value={targetOf(config)}
          onChange={(event) =>
            onChange({ ...config, targetTypeId: event.target.value || undefined })
          }
        >
          <option value="">—</option>
          {tables.map((table) => (
            <option key={table.id} value={table.id}>
              {table.name}
            </option>
          ))}
        </select>
      ) : (
        <input
          id={id}
          className="w-64 rounded border px-2 py-1 font-mono text-xs"
          placeholder="target type id"
          value={targetOf(config)}
          onChange={(event) =>
            onChange({ ...config, targetTypeId: event.target.value || undefined })
          }
        />
      )}
      {/* B30 (legacy showfullLink): "Order 1042 | Line 3" instead of "Line 3". */}
      <span className="ml-2 flex items-center gap-1">
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={config.fullPath === true}
            onChange={(event) => {
              const next = { ...config, fullPath: event.target.checked || undefined };
              if (next.fullPath === undefined) delete next.fullPath;
              onChange(next);
            }}
          />
          full path labels
        </label>
        <HelpTip label="Help about full path labels">
          Label referenced records with their parent record too — “Order 1042 | Line 3” instead of
          “Line 3”. Useful when the target is a sub-table whose records repeat names across parents.
        </HelpTip>
      </span>
    </span>
  );
}

function RefPicker({
  config,
  context,
  onPick,
}: Pick<FieldInputProps, "config" | "context"> & { onPick: (ref: EntryRef) => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<EntryRef[]>([]);
  const targetTypeId = targetOf(config);
  const search = context?.searchEntries;

  useEffect(() => {
    if (!search || !targetTypeId) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      search(targetTypeId, query)
        .then((found) => {
          if (!cancelled) setResults(found);
        })
        .catch(() => setResults([]));
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, targetTypeId, search]);

  if (!search)
    return <span className="text-sm text-gray-500 dark:text-gray-400">lookups unavailable</span>;
  return (
    <span className="relative">
      <input
        className="w-40 rounded border px-2 py-1 text-sm"
        placeholder="Search records…"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {results.length > 0 && query !== "" && (
        <span className="absolute left-0 top-8 z-10 block max-h-48 w-56 overflow-y-auto rounded border bg-white shadow">
          {results.map((ref) => (
            <button
              key={ref.id}
              type="button"
              className="block w-full px-2 py-1 text-left text-sm hover:bg-gray-50"
              onClick={() => {
                onPick(ref);
                setQuery("");
                setResults([]);
              }}
            >
              {ref.label}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}

function RefChip({ id, label, onRemove }: { id: string; label?: string; onRemove: () => void }) {
  return (
    <span className="flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-sm text-indigo-800">
      {label ?? `${id.slice(0, 8)}…`}
      <button
        type="button"
        className="text-indigo-300 hover:text-red-600 dark:text-red-400"
        onClick={onRemove}
      >
        ×
      </button>
    </span>
  );
}

function singleKind(kind: string): FieldTypeClientPlugin {
  return {
    kind,
    ConfigEditor: TargetEditor,
    Input: ({ value, onChange, config, context }) => {
      const [picked, setPicked] = useState<EntryRef | null>(null);
      const id = typeof value === "string" ? value : null;
      return (
        <span className="flex flex-wrap items-center gap-1">
          {id && (
            <RefChip
              id={id}
              label={picked?.id === id ? picked.label : context?.resolveRef?.(id)}
              onRemove={() => onChange(null)}
            />
          )}
          {!id && (
            <RefPicker
              config={config}
              context={context}
              onPick={(ref) => {
                setPicked(ref);
                onChange(ref.id);
              }}
            />
          )}
        </span>
      );
    },
    Cell: ({ value, context }) => {
      if (typeof value !== "string" || !value) return <span />;
      const label = context?.resolveRef?.(value);
      return (
        <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-sm text-indigo-800">
          {label ?? `${value.slice(0, 8)}…`}
        </span>
      );
    },
  };
}

const multiKind: FieldTypeClientPlugin = {
  kind: "multiselect",
  ConfigEditor: TargetEditor,
  Input: ({ value, onChange, config, context }) => {
    const [labels, setLabels] = useState<Record<string, string>>({});
    const ids = Array.isArray(value) ? (value as string[]) : [];
    return (
      <span className="flex flex-wrap items-center gap-1">
        {ids.map((id) => (
          <RefChip
            key={id}
            id={id}
            label={labels[id] ?? context?.resolveRef?.(id)}
            onRemove={() => {
              const next = ids.filter((candidate) => candidate !== id);
              onChange(next.length > 0 ? next : null);
            }}
          />
        ))}
        <RefPicker
          config={config}
          context={context}
          onPick={(ref) => {
            if (ids.includes(ref.id)) return;
            setLabels((previous) => ({ ...previous, [ref.id]: ref.label }));
            onChange([...ids, ref.id]);
          }}
        />
      </span>
    );
  },
  Cell: ({ value, context }) => {
    const ids = Array.isArray(value) ? (value as string[]) : [];
    return (
      <span className="flex flex-wrap gap-1">
        {ids.map((id) => (
          <span key={id} className="rounded-full bg-indigo-50 px-2 py-0.5 text-sm text-indigo-800">
            {context?.resolveRef?.(id) ?? `${id.slice(0, 8)}…`}
          </span>
        ))}
      </span>
    );
  },
};

export default defineClientPlugin({
  name: "@simitless/field-relation",
  fieldTypes: [singleKind("objectselect"), singleKind("objectsuggest"), multiKind],
});
