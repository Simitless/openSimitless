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
  ],
});
