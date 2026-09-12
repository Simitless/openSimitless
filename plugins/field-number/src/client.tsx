import { defineClientPlugin, HelpTip, useAutofocusRef } from "@simitless/plugin-sdk/client";

export default defineClientPlugin({
  name: "@simitless/field-number",
  fieldTypes: [
    {
      kind: "number",
      Input: ({ value, onChange, config, autoFocus }) => (
        <input
          className="w-full rounded border px-2 py-1 text-right"
          type="number"
          ref={useAutofocusRef<HTMLInputElement>(autoFocus)}
          step={
            typeof config.step === "number" && config.step > 0
              ? config.step
              : config.integer
                ? 1
                : "any"
          }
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
      ConfigEditor: ({ config, onChange }) => (
        <div className="flex flex-wrap items-center gap-2 text-sm text-gray-500">
          <label className="flex items-center gap-2">
            transform on save
            <select
              className="rounded border px-2 py-1"
              value={typeof config.transform === "string" ? config.transform : ""}
              onChange={(event) =>
                onChange({ ...config, transform: event.target.value || undefined })
              }
            >
              <option value="">none</option>
              <option value="round">round</option>
              <option value="floor">floor</option>
              <option value="ceil">ceil</option>
              <option value="abs">absolute</option>
            </select>
          </label>
          <span className="flex items-center gap-1">
            <label className="flex items-center gap-2">
              step
              <input
                className="w-20 rounded border px-2 py-1"
                type="number"
                min={0}
                step="any"
                placeholder="any"
                value={typeof config.step === "number" ? config.step : ""}
                onChange={(event) =>
                  onChange({
                    ...config,
                    step: Number.isFinite(event.target.valueAsNumber)
                      ? event.target.valueAsNumber
                      : undefined,
                  })
                }
              />
            </label>
            <HelpTip label="Help about step">
              How far one press of an arrow key — or one click of the spinner — moves the value.
            </HelpTip>
          </span>
          {config.transform === "round" && (
            <label className="flex items-center gap-2">
              decimals
              <input
                className="w-16 rounded border px-2 py-1"
                type="number"
                min={0}
                max={6}
                value={typeof config.precision === "number" ? config.precision : 0}
                onChange={(event) =>
                  onChange({ ...config, precision: event.target.valueAsNumber || 0 })
                }
              />
            </label>
          )}
        </div>
      ),
      // Legacy stats: average / range / deviation / distribution.
      Stats: ({ values, total }) => {
        const numbers = values.filter((value): value is number => typeof value === "number");
        if (numbers.length === 0)
          return <span className="text-xs text-gray-500 dark:text-gray-400">no values</span>;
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
