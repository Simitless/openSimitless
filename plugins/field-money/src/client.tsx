import type { FieldConfig } from "@simitless/plugin-sdk";
import { defineClientPlugin, useAutofocusRef } from "@simitless/plugin-sdk/client";

function currencyOf(config: FieldConfig): string {
  return typeof config.currency === "string" && config.currency ? config.currency : "EUR";
}

export default defineClientPlugin({
  name: "@simitless/field-money",
  fieldTypes: [
    {
      kind: "money",
      ConfigEditor: ({ config, onChange }) => (
        <label className="block text-sm">
          <span className="text-gray-500">Currency</span>
          <select
            className="ml-2 rounded border px-2 py-0.5"
            value={currencyOf(config)}
            onChange={(event) => onChange({ ...config, currency: event.target.value })}
          >
            {["EUR", "USD", "GBP", "CHF", "CAD", "JPY"].map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </label>
      ),
      Input: ({ value, onChange, config, autoFocus }) => (
        <span className="flex items-center gap-1">
          <input
            className="w-28 rounded border px-2 py-1 text-right"
            type="number"
            step="0.01"
            ref={useAutofocusRef<HTMLInputElement>(autoFocus)}
            value={typeof value === "number" ? value : ""}
            onChange={(event) => {
              const parsed = event.target.valueAsNumber;
              onChange(Number.isFinite(parsed) ? parsed : null);
            }}
          />
          <span className="text-sm text-gray-500">{currencyOf(config)}</span>
        </span>
      ),
      Cell: ({ value, config }) => (
        <span className="tabular-nums">
          {typeof value === "number"
            ? new Intl.NumberFormat(undefined, {
                style: "currency",
                currency: currencyOf(config),
              }).format(value)
            : ""}
        </span>
      ),
    },
  ],
});
