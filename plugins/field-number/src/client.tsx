import { defineClientPlugin } from "@simitless/plugin-sdk/client";

export default defineClientPlugin({
  name: "@simitless/field-number",
  fieldTypes: [
    {
      kind: "number",
      Input: ({ value, onChange, config, autoFocus }) => (
        <input
          className="w-full rounded border px-2 py-1 text-right"
          type="number"
          autoFocus={autoFocus}
          step={config.integer ? 1 : "any"}
          min={typeof config.min === "number" ? config.min : undefined}
          max={typeof config.max === "number" ? config.max : undefined}
          value={typeof value === "number" ? value : ""}
          onChange={(event) => {
            const parsed = event.target.valueAsNumber;
            onChange(Number.isFinite(parsed) ? parsed : null);
          }}
        />
      ),
      Cell: ({ value }) => (
        <span className="tabular-nums">{typeof value === "number" ? String(value) : ""}</span>
      ),
    },
  ],
});
