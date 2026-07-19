import { defineClientPlugin } from "@simitless/plugin-sdk/client";

export default defineClientPlugin({
  name: "@simitless/field-color",
  fieldTypes: [
    {
      kind: "color",
      Input: ({ value, onChange, autoFocus }) => (
        <input
          className="h-8 w-12 cursor-pointer rounded border"
          type="color"
          autoFocus={autoFocus}
          value={typeof value === "string" ? value : "#888888"}
          onChange={(event) => onChange(event.target.value)}
        />
      ),
      Cell: ({ value }) =>
        typeof value === "string" && value ? (
          <span className="flex items-center gap-2">
            <span
              className="inline-block size-4 rounded border"
              style={{ backgroundColor: value }}
            />
            <span className="tabular-nums text-gray-500">{value}</span>
          </span>
        ) : (
          <span />
        ),
    },
  ],
});
