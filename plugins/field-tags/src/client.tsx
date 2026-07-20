import { useState } from "react";
import { defineClientPlugin } from "@simitless/plugin-sdk/client";

function tagsOf(value: unknown): string[] {
  return Array.isArray(value) ? (value as string[]) : [];
}

export default defineClientPlugin({
  name: "@simitless/field-tags",
  fieldTypes: [
    {
      kind: "tags",
      Input: ({ value, onChange, autoFocus }) => {
        const tags = tagsOf(value);
        const [draft, setDraft] = useState("");
        const commit = () => {
          const tag = draft.trim();
          if (tag && !tags.includes(tag)) onChange([...tags, tag]);
          setDraft("");
        };
        return (
          <span className="flex flex-wrap items-center gap-1">
            {tags.map((tag) => (
              <span key={tag} className="flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-sm">
                {tag}
                <button
                  type="button"
                  className="text-gray-400 hover:text-red-500"
                  onClick={() => {
                    const next = tags.filter((candidate) => candidate !== tag);
                    onChange(next.length > 0 ? next : null);
                  }}
                >
                  ×
                </button>
              </span>
            ))}
            <input
              className="w-24 rounded border px-2 py-0.5 text-sm"
              placeholder="Add…"
              autoFocus={autoFocus}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === ",") {
                  event.preventDefault();
                  commit();
                }
              }}
              onBlur={commit}
            />
          </span>
        );
      },
      Cell: ({ value }) => (
        <span className="flex flex-wrap gap-1">
          {tagsOf(value).map((tag) => (
            <span key={tag} className="rounded-full bg-gray-100 px-2 py-0.5 text-sm">
              {tag}
            </span>
          ))}
        </span>
      ),
    },
    {
      kind: "categoriestags",
      ConfigEditor: ({ config, onChange }) => (
        <label className="block text-sm">
          <span className="text-gray-500">Categories (one per line)</span>
          <textarea
            className="mt-1 w-full rounded border px-2 py-1"
            rows={3}
            value={(Array.isArray(config.options) ? (config.options as string[]) : []).join("\n")}
            onChange={(event) =>
              onChange({
                ...config,
                options: event.target.value
                  .split("\n")
                  .map((option) => option.trim())
                  .filter(Boolean),
              })
            }
          />
        </label>
      ),
      Input: ({ value, onChange, config }) => {
        const selected = tagsOf(value);
        const options = Array.isArray(config.options) ? (config.options as string[]) : [];
        return (
          <span className="flex flex-wrap gap-1">
            {options.map((option) => {
              const active = selected.includes(option);
              return (
                <button
                  key={option}
                  type="button"
                  className={`rounded-full border px-2 py-0.5 text-sm ${
                    active ? "border-blue-600 bg-blue-600 text-white" : "hover:bg-gray-50"
                  }`}
                  onClick={() => {
                    const next = active
                      ? selected.filter((candidate) => candidate !== option)
                      : [...selected, option];
                    onChange(next.length > 0 ? next : null);
                  }}
                >
                  {option}
                </button>
              );
            })}
          </span>
        );
      },
      Cell: ({ value }) => (
        <span className="flex flex-wrap gap-1">
          {tagsOf(value).map((tag) => (
            <span key={tag} className="rounded-full bg-blue-50 px-2 py-0.5 text-sm text-blue-800">
              {tag}
            </span>
          ))}
        </span>
      ),
    },
  ],
});
