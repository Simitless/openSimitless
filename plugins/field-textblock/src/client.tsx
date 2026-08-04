import { defineClientPlugin, useAutofocusRef } from "@simitless/plugin-sdk/client";

export default defineClientPlugin({
  name: "@simitless/field-textblock",
  fieldTypes: [
    {
      kind: "textblock",
      // B30 (legacy opts.blockH): how tall the editor opens.
      ConfigEditor: ({ config, onChange }) => (
        <label className="flex items-center gap-1 text-sm">
          <span className="text-gray-500">Editor rows</span>
          <input
            className="w-16 rounded border px-2 py-0.5 text-right"
            type="number"
            min={1}
            max={40}
            placeholder="3"
            value={typeof config.rows === "number" ? config.rows : ""}
            onChange={(event) => {
              const next = {
                ...config,
                rows: Number.isFinite(event.target.valueAsNumber)
                  ? Math.max(1, Math.min(40, Math.trunc(event.target.valueAsNumber)))
                  : undefined,
              };
              if (next.rows === undefined) delete next.rows;
              onChange(next);
            }}
          />
        </label>
      ),
      Input: ({ value, onChange, autoFocus, config }) => (
        <textarea
          className="w-full rounded border px-2 py-1"
          rows={typeof config.rows === "number" && config.rows > 0 ? config.rows : 3}
          ref={useAutofocusRef<HTMLTextAreaElement>(autoFocus)}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
        />
      ),
      Cell: ({ value }) => (
        <span className="line-clamp-2 whitespace-pre-line">
          {typeof value === "string" ? value : ""}
        </span>
      ),
    },
  ],
});
