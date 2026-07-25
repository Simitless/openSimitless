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
        if (!enriched) return <span className="text-gray-400">(fetched after save)</span>;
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
            className={enriched.error ? "text-red-500" : ""}
            title={`from ${enriched.source ?? "?"} at ${enriched.fetchedAt ?? "?"}`}
          >
            {enriched.error ? "⚠" : short(enriched.value)}
          </span>
        );
      },
      ConfigEditor: ({ config, onChange }) => {
        const input = (config.input ?? {}) as { formula?: string };
        return (
          <div className="space-y-2 text-sm">
            <label className="block">
              <span className="text-gray-500">
                Lookup input — a formula over this row, e.g.{" "}
                <code className="text-xs">concat({"{{street}}"}, ", ", {"{{city}}"})</code>
              </span>
              <input
                className="mt-1 w-full rounded border px-2 py-1 font-mono text-xs"
                value={input.formula ?? ""}
                onChange={(event) =>
                  onChange({ ...config, input: { formula: event.target.value } })
                }
              />
            </label>
            <label className="block">
              <span className="text-gray-500">
                Source URL — <code className="text-xs">{"{input}"}</code> is replaced with the
                value above (public hosts only)
              </span>
              <input
                className="mt-1 w-full rounded border px-2 py-1 font-mono text-xs"
                placeholder="https://api.example.com/lookup?q={input}"
                value={typeof config.urlTemplate === "string" ? config.urlTemplate : ""}
                onChange={(event) => onChange({ ...config, urlTemplate: event.target.value })}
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
            <p className="text-xs text-gray-400">
              Fetched after each save, only when the input changes. The response is stored with
              its source and time, and formulas can read it with{" "}
              <code>getfield({"{{thisField}}"}, "key")</code>.
            </p>
          </div>
        );
      },
    },
  ],
});
