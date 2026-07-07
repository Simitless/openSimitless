import { defineClientPlugin } from "@simitless/plugin-sdk/client";

export default defineClientPlugin({
  name: "@simitless/field-calculation",
  fieldTypes: [
    {
      kind: "calculation",
      ConfigEditor: ({ config, onChange }) => (
        <label className="block text-sm">
          <span className="text-gray-500">
            Formula — reference fields as {"{{fieldId}}"}, e.g.{" "}
            <code className="text-xs">round({"{{price}}"} * 1.2, 2)</code>
          </span>
          <textarea
            className="mt-1 w-full rounded border px-2 py-1 font-mono text-xs"
            rows={2}
            value={typeof config.formula === "string" ? config.formula : ""}
            onChange={(event) => onChange({ ...config, formula: event.target.value })}
          />
        </label>
      ),
      // Computed server-side; the input is read-only.
      Input: ({ value }) => (
        <span className="text-gray-500">
          {value === undefined || value === null ? "(computed on save)" : String(value)}
        </span>
      ),
      Cell: ({ value }) => {
        const text = value === undefined || value === null ? "" : String(value);
        return (
          <span className={text.startsWith("#ERR") ? "text-red-500" : "tabular-nums"}>
            {text}
          </span>
        );
      },
    },
  ],
});
