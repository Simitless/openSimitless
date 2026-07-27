import type { FieldConfig } from "@simitless/plugin-sdk";
import { defineClientPlugin } from "@simitless/plugin-sdk/client";

function maxOf(config: FieldConfig): number {
  return typeof config.max === "number" && config.max > 0 ? config.max : 5;
}

function Stars({ count, max }: { count: number; max: number }) {
  return (
    <span className="tabular-nums text-amber-500">
      {"★".repeat(count)}
      <span className="text-gray-300">{"★".repeat(Math.max(0, max - count))}</span>
    </span>
  );
}

export default defineClientPlugin({
  name: "@simitless/field-rating",
  fieldTypes: [
    {
      kind: "rating",
      ConfigEditor: ({ config, onChange }) => (
        <label className="block text-sm">
          <span className="text-gray-500">Maximum</span>
          <input
            className="ml-2 w-16 rounded border px-2 py-0.5 text-right"
            type="number"
            min={1}
            max={10}
            value={maxOf(config)}
            onChange={(event) =>
              onChange({ ...config, max: Math.max(1, event.target.valueAsNumber || 5) })
            }
          />
        </label>
      ),
      Input: ({ value, onChange, config }) => {
        const max = maxOf(config);
        const current = typeof value === "number" ? value : 0;
        return (
          <span className="flex items-center gap-0.5">
            {Array.from({ length: max }, (_, index) => (
              <button
                key={index}
                type="button"
                className={
                  index < current ? "text-amber-500" : "text-gray-300 hover:text-amber-300"
                }
                onClick={() => onChange(index + 1 === current ? null : index + 1)}
              >
                ★
              </button>
            ))}
          </span>
        );
      },
      Cell: ({ value, config }) =>
        typeof value === "number" ? <Stars count={value} max={maxOf(config)} /> : <span />,
      Stats: ({ values, total, config }) => {
        const numbers = values.filter((value): value is number => typeof value === "number");
        if (numbers.length === 0) return <span className="text-xs text-gray-400">no values</span>;
        const avg = numbers.reduce((a, b) => a + b, 0) / numbers.length;
        return (
          <div className="text-xs">
            <p className="text-gray-600">
              {numbers.length}/{total} rated · avg {Math.round(avg * 10) / 10}
            </p>
            <Stars count={Math.round(avg)} max={maxOf(config)} />
          </div>
        );
      },
    },
  ],
});
