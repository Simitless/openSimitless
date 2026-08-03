import { defineClientPlugin, useAutofocusRef } from "@simitless/plugin-sdk/client";

export default defineClientPlugin({
  name: "@simitless/field-order",
  fieldTypes: [
    {
      kind: "order",
      Input: ({ value, onChange, autoFocus }) => (
        <input
          className="w-20 rounded border px-2 py-1 text-right"
          type="number"
          step={1}
          ref={useAutofocusRef<HTMLInputElement>(autoFocus)}
          value={typeof value === "number" ? value : ""}
          onChange={(event) => {
            const parsed = event.target.valueAsNumber;
            onChange(Number.isInteger(parsed) ? parsed : null);
          }}
        />
      ),
      Cell: ({ value }) => (
        <span className="tabular-nums text-gray-500">
          {typeof value === "number" ? `#${value}` : ""}
        </span>
      ),
    },
  ],
});
