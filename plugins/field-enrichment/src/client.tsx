import { defineClientPlugin } from "@simitless/plugin-sdk/client";

/** The stored shape — mirrored from the server half (client stays React-only). */
interface EnrichedValue {
  value?: unknown;
  input?: string;
  source?: string;
  fetchedAt?: string;
  error?: string;
}

const asEnriched = (value: unknown): EnrichedValue | null =>
  value && typeof value === "object" ? (value as EnrichedValue) : null;

const short = (value: unknown): string => {
  if (value === null || value === undefined) return "";
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return text.length > 80 ? `${text.slice(0, 77)}…` : text;
};

export default defineClientPlugin({
  name: "@simitless/field-enrichment",
  fieldTypes: [
    {
      kind: "enrichment",
      // Server-managed: the input shows provenance, never an editor.
      Input: ({ value }) => {
        const enriched = asEnriched(value);
        if (!enriched)
          return <span className="text-gray-500 dark:text-gray-400">(fetched after save)</span>;
        return (
          <span
            className={enriched.error ? "text-red-600" : "text-gray-600"}
            title={`from ${enriched.source ?? "?"} at ${enriched.fetchedAt ?? "?"} for "${enriched.input ?? ""}"`}
          >
            {enriched.error ? `⚠ ${enriched.error}` : short(enriched.value)}
          </span>
        );
      },
      Cell: ({ value }) => {
        const enriched = asEnriched(value);
        if (!enriched) return <span className="text-gray-300">—</span>;
        return (
          <span
            className={enriched.error ? "text-red-600 dark:text-red-400" : ""}
            title={`from ${enriched.source ?? "?"} at ${enriched.fetchedAt ?? "?"}`}
          >
            {enriched.error ? "⚠" : short(enriched.value)}
          </span>
        );
      },
      ConfigEditor: ({ config, onChange }) => {
        const input = (config.input ?? {}) as { formula?: string };
        const named = (config.inputs ?? null) as Record<string, { formula?: string }> | null;
        return (
          <div className="space-y-2 text-sm">
            {named === null ? (
              <label className="block">
                <span className="text-gray-500">
                  Lookup input — a formula over this row, e.g.{" "}
                  <code className="text-xs">
                    concat({"{{street}}"}, ", ", {"{{city}}"})
                  </code>
                </span>
                <input
                  className="mt-1 w-full rounded border px-2 py-1 font-mono text-xs"
                  value={input.formula ?? ""}
                  onChange={(event) =>
                    onChange({ ...config, input: { formula: event.target.value } })
                  }
                />
                <button
                  type="button"
                  className="mt-1 text-xs text-blue-600 hover:underline"
                  title="For URLs needing several values, e.g. {lat} and {lon}"
                  onClick={() => {
                    const { input: single, ...rest } = config;
                    onChange({
                      ...rest,
                      inputs: { input: (single as object) ?? { formula: "" } },
                    });
                  }}
                >
                  + use several named inputs
                </button>
              </label>
            ) : (
              <div className="space-y-1">
                <span className="text-gray-500">
                  Named inputs — each becomes a {"{name}"} placeholder in the URL
                </span>
                {Object.entries(named).map(([name, formula]) => (
                  <div key={name} className="flex items-center gap-1">
                    <input
                      className="w-24 rounded border px-2 py-1 font-mono text-xs"
                      value={name}
                      onChange={(event) => {
                        const next = { ...named };
                        delete next[name];
                        next[event.target.value] = formula;
                        onChange({ ...config, inputs: next });
                      }}
                    />
                    <input
                      className="flex-1 rounded border px-2 py-1 font-mono text-xs"
                      placeholder="formula, e.g. left({{vat}}, 2)"
                      value={formula.formula ?? ""}
                      onChange={(event) => {
                        // Drop a stale tree: the text just typed is the truth
                        // now, and the server re-canonicalises on save.
                        onChange({
                          ...config,
                          inputs: { ...named, [name]: { formula: event.target.value } },
                        });
                      }}
                    />
                    <button
                      type="button"
                      className="text-xs text-red-600 dark:text-red-400 hover:underline"
                      onClick={() => {
                        const next = { ...named };
                        delete next[name];
                        onChange({ ...config, inputs: next });
                      }}
                    >
                      ✕
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  className="text-xs text-blue-600 hover:underline"
                  onClick={() =>
                    onChange({
                      ...config,
                      inputs: {
                        ...named,
                        [`input${Object.keys(named).length + 1}`]: { formula: "" },
                      },
                    })
                  }
                >
                  + add input
                </button>
              </div>
            )}
            <label className="block">
              <span className="text-gray-500">
                Source URL — <code className="text-xs">{"{input}"}</code> is replaced with the value
                above (public hosts only)
              </span>
              <input
                className="mt-1 w-full rounded border px-2 py-1 font-mono text-xs"
                placeholder="https://api.example.com/lookup?q={input}"
                value={typeof config.urlTemplate === "string" ? config.urlTemplate : ""}
                onChange={(event) => onChange({ ...config, urlTemplate: event.target.value })}
              />
            </label>
            <label className="block">
              <span className="text-gray-500">
                Authorization header (optional) — use{" "}
                <code className="text-xs">{"{secret:NAME}"}</code> for a stored workspace
                credential, never the key itself
              </span>
              <input
                className="mt-1 w-full rounded border px-2 py-1 font-mono text-xs"
                placeholder="Bearer {secret:INSEE_KEY}"
                value={((config.headers ?? {}) as Record<string, string>).Authorization ?? ""}
                onChange={(event) => {
                  const value = event.target.value;
                  const headers = { ...((config.headers ?? {}) as Record<string, string>) };
                  if (value.trim() === "") delete headers.Authorization;
                  else headers.Authorization = value;
                  onChange(
                    Object.keys(headers).length > 0
                      ? { ...config, headers }
                      : (() => {
                          const { headers: _gone, ...rest } = config;
                          void _gone;
                          return rest;
                        })(),
                  );
                }}
              />
            </label>
            <label className="block">
              <span className="text-gray-500">Keep only (dot-path into the JSON, optional)</span>
              <input
                className="mt-1 w-full rounded border px-2 py-1 font-mono text-xs"
                placeholder="results.0.geometry"
                value={typeof config.resultPath === "string" ? config.resultPath : ""}
                onChange={(event) => onChange({ ...config, resultPath: event.target.value })}
              />
            </label>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Fetched after each save, only when the input changes. The response is stored with its
              source and time, and formulas can read it with{" "}
              <code>getfield({"{{thisField}}"}, "key")</code>.
            </p>
          </div>
        );
      },
    },
  ],
});
