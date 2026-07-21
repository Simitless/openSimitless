import { defineClientPlugin } from "@simitless/plugin-sdk/client";

export default defineClientPlugin({
  name: "@simitless/field-text",
  fieldTypes: [
    {
      kind: "text",
      Input: ({ value, onChange, autoFocus }) => (
        <input
          className="w-full rounded border px-2 py-1"
          type="text"
          autoFocus={autoFocus}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
        />
      ),
      Cell: ({ value }) => <span>{typeof value === "string" ? value : ""}</span>,
      ConfigEditor: ({ config, onChange }) => (
        <label className="flex items-center gap-2 text-sm text-gray-500">
          transform on save
          <select
            className="rounded border px-2 py-1"
            value={typeof config.transform === "string" ? config.transform : ""}
            onChange={(event) =>
              onChange({ ...config, transform: event.target.value || undefined })
            }
          >
            <option value="">none</option>
            <option value="trim">trim</option>
            <option value="uppercase">UPPERCASE</option>
            <option value="lowercase">lowercase</option>
            <option value="capitalize">Capitalize</option>
            <option value="slug">slug-case</option>
          </select>
        </label>
      ),
      // Legacy text stats: fill rate + most frequent values.
      Stats: ({ values, total }) => {
        const texts = values.filter((value): value is string => typeof value === "string" && value !== "");
        const counts = new Map<string, number>();
        for (const text of texts) counts.set(text, (counts.get(text) ?? 0) + 1);
        const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
        return (
          <div className="text-xs">
            <p className="text-gray-600">
              {texts.length}/{total} filled · {counts.size} distinct
            </p>
            {top.map(([text, count]) => (
              <p key={text} className="truncate text-gray-500">
                {count}× {text}
              </p>
            ))}
          </div>
        );
      },
    },
  ],
});
