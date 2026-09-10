import { defineClientPlugin } from "@simitless/plugin-sdk/client";

export default defineClientPlugin({
  name: "@simitless/field-votes",
  fieldTypes: [
    {
      kind: "voting",
      Input: ({ value, onChange }) => (
        <span className="flex items-center gap-1">
          {([1, -1] as const).map((stance) => (
            <button
              key={stance}
              type="button"
              className={`rounded-full border px-2 py-0.5 text-sm ${
                value === stance
                  ? stance === 1
                    ? "border-green-600 bg-green-50 text-green-700"
                    : "border-red-600 bg-red-50 text-red-700"
                  : "text-gray-500 dark:text-gray-400 hover:bg-gray-50"
              }`}
              onClick={() => onChange(value === stance ? 0 : stance)}
            >
              {stance === 1 ? "👍" : "👎"}
            </button>
          ))}
        </span>
      ),
      Cell: ({ value }) => (
        <span>{value === 1 ? "👍" : value === -1 ? "👎" : value === 0 ? "—" : ""}</span>
      ),
    },
    {
      kind: "cumulvote",
      Input: ({ value, onChange }) => {
        const current = typeof value === "number" ? value : 0;
        return (
          <span className="flex items-center gap-1">
            <button
              type="button"
              className="rounded border px-2 py-0.5 text-sm hover:bg-gray-50"
              onClick={() => onChange(current - 1)}
            >
              −
            </button>
            <span className="w-10 text-center tabular-nums">{current}</span>
            <button
              type="button"
              className="rounded border px-2 py-0.5 text-sm hover:bg-gray-50"
              onClick={() => onChange(current + 1)}
            >
              +
            </button>
          </span>
        );
      },
      Cell: ({ value }) => (
        <span
          className={`tabular-nums ${
            typeof value === "number" && value > 0
              ? "text-green-600"
              : typeof value === "number" && value < 0
                ? "text-red-600"
                : ""
          }`}
        >
          {typeof value === "number" ? (value > 0 ? `+${value}` : String(value)) : ""}
        </span>
      ),
    },
  ],
});
