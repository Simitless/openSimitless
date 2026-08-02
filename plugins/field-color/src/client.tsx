import { defineClientPlugin, useAutofocusRef } from "@simitless/plugin-sdk/client";

export default defineClientPlugin({
  name: "@simitless/field-color",
  fieldTypes: [
    {
      kind: "color",
      Input: ({ value, onChange, autoFocus }) => (
        <input
          className="h-8 w-12 cursor-pointer rounded border"
          type="color"
          ref={useAutofocusRef<HTMLInputElement>(autoFocus)}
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
      // Legacy color stats: swatch frequency.
      Stats: ({ values, total }) => {
        const colors = values.filter(
          (value): value is string => typeof value === "string" && value !== "",
        );
        const counts = new Map<string, number>();
        for (const color of colors) counts.set(color, (counts.get(color) ?? 0) + 1);
        const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
        return (
          <div className="text-xs">
            <p className="text-gray-600">
              {colors.length}/{total} filled · {counts.size} distinct
            </p>
            <div className="mt-1 flex flex-wrap gap-1">
              {top.map(([color, count]) => (
                <span key={color} className="flex items-center gap-1 text-gray-500">
                  <span
                    className="inline-block size-4 rounded border"
                    style={{ backgroundColor: color }}
                    title={color}
                  />
                  {count}×
                </span>
              ))}
            </div>
          </div>
        );
      },
    },
  ],
});
