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
      // Legacy stats: average / range / deviation / distribution.
      Stats: ({ values, total }) => {
        const numbers = values.filter((value): value is number => typeof value === "number");
        if (numbers.length === 0) return <span className="text-xs text-gray-400">no values</span>;
        const sum = numbers.reduce((a, b) => a + b, 0);
        const avg = sum / numbers.length;
        const min = Math.min(...numbers);
        const max = Math.max(...numbers);
        const stddev = Math.sqrt(
          numbers.reduce((acc, n) => acc + (n - avg) ** 2, 0) / numbers.length,
        );
        const round = (n: number) => Math.round(n * 100) / 100;
        const buckets = Array.from({ length: 8 }, () => 0);
        const span = max - min || 1;
        for (const n of numbers) {
          buckets[Math.min(7, Math.floor(((n - min) / span) * 8))]!++;
        }
        const peak = Math.max(...buckets, 1);
        return (
          <div className="text-xs">
            <p className="tabular-nums text-gray-600">
              n={numbers.length}/{total} · Σ {round(sum)} · avg {round(avg)} · min {round(min)} ·
              max {round(max)} · σ {round(stddev)}
            </p>
            <div className="mt-1 flex h-6 items-end gap-px">
              {buckets.map((count, index) => (
                <span
                  key={index}
                  className="w-3 rounded-t bg-blue-400"
                  style={{ height: `${(count / peak) * 100}%` }}
                  title={String(count)}
                />
              ))}
            </div>
          </div>
        );
      },
    },
  ],
});
