import { defineClientPlugin, useAutofocusRef } from "@simitless/plugin-sdk/client";

function format(total: number): string {
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return `${hours}h ${String(minutes).padStart(2, "0")}m`;
}

export default defineClientPlugin({
  name: "@simitless/field-duration",
  fieldTypes: [
    {
      kind: "duration",
      Input: ({ value, onChange, autoFocus }) => {
        const total = typeof value === "number" ? value : 0;
        const hours = Math.floor(total / 3600);
        const minutes = Math.floor((total % 3600) / 60);
        const set = (h: number, m: number) => {
          const seconds = h * 3600 + m * 60;
          onChange(seconds === 0 && value === undefined ? null : seconds);
        };
        const hoursRef = useAutofocusRef<HTMLInputElement>(autoFocus);
        return (
          <span className="flex items-center gap-1">
            <input
              className="w-16 rounded border px-2 py-1 text-right"
              type="number"
              min={0}
              ref={hoursRef}
              value={hours}
              onChange={(event) => set(Math.max(0, event.target.valueAsNumber || 0), minutes)}
            />
            h
            <input
              className="w-16 rounded border px-2 py-1 text-right"
              type="number"
              min={0}
              max={59}
              value={minutes}
              onChange={(event) =>
                set(hours, Math.min(59, Math.max(0, event.target.valueAsNumber || 0)))
              }
            />
            m
          </span>
        );
      },
      Cell: ({ value }) => (
        <span className="tabular-nums">{typeof value === "number" ? format(value) : ""}</span>
      ),
      // Legacy duration stats: total, average, min/max.
      Stats: ({ values, total }) => {
        const durations = values.filter((value): value is number => typeof value === "number");
        if (durations.length === 0)
          return <span className="text-xs text-gray-500 dark:text-gray-400">no values</span>;
        const sum = durations.reduce((a, b) => a + b, 0);
        return (
          <div className="text-xs">
            <p className="tabular-nums text-gray-600">
              n={durations.length}/{total} · Σ {format(sum)} · avg {format(sum / durations.length)}{" "}
              · min {format(Math.min(...durations))} · max {format(Math.max(...durations))}
            </p>
          </div>
        );
      },
    },
  ],
});
