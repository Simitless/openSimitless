import type { FieldConfig } from "@simitless/plugin-sdk";
import { defineClientPlugin } from "@simitless/plugin-sdk/client";
import { RATING_ICONS } from "./index";

function maxOf(config: FieldConfig): number {
  return typeof config.max === "number" && config.max > 0 ? config.max : 5;
}

/** B30 (legacy opts.icon): rate with hearts, flags… — ★ unless chosen otherwise. */
function iconOf(config: FieldConfig): string {
  const chosen = typeof config.icon === "string" ? config.icon : "star";
  return RATING_ICONS[chosen as keyof typeof RATING_ICONS] ?? RATING_ICONS.star;
}

function Stars({ count, max, icon }: { count: number; max: number; icon: string }) {
  return (
    <span className="tabular-nums text-amber-500">
      {icon.repeat(count)}
      <span className="text-gray-300">{icon.repeat(Math.max(0, max - count))}</span>
    </span>
  );
}

export default defineClientPlugin({
  name: "@simitless/field-rating",
  fieldTypes: [
    {
      kind: "rating",
      ConfigEditor: ({ config, onChange }) => (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <label className="flex items-center gap-1">
            <span className="text-gray-500">Maximum</span>
            <input
              className="w-16 rounded border px-2 py-0.5 text-right"
              type="number"
              min={1}
              max={10}
              value={maxOf(config)}
              onChange={(event) =>
                onChange({ ...config, max: Math.max(1, event.target.valueAsNumber || 5) })
              }
            />
          </label>
          <label className="flex items-center gap-1">
            <span className="text-gray-500">Icon</span>
            <select
              className="rounded border px-2 py-0.5"
              value={typeof config.icon === "string" ? config.icon : "star"}
              onChange={(event) =>
                onChange({
                  ...config,
                  icon: event.target.value === "star" ? undefined : event.target.value,
                })
              }
            >
              {Object.entries(RATING_ICONS).map(([name, glyph]) => (
                <option key={name} value={name}>
                  {glyph} {name}
                </option>
              ))}
            </select>
          </label>
        </div>
      ),
      Input: ({ value, onChange, config }) => {
        const max = maxOf(config);
        const icon = iconOf(config);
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
                {icon}
              </button>
            ))}
          </span>
        );
      },
      Cell: ({ value, config }) =>
        typeof value === "number" ? (
          <Stars count={value} max={maxOf(config)} icon={iconOf(config)} />
        ) : (
          <span />
        ),
      Stats: ({ values, total, config }) => {
        const numbers = values.filter((value): value is number => typeof value === "number");
        if (numbers.length === 0)
          return <span className="text-xs text-gray-500 dark:text-gray-400">no values</span>;
        const avg = numbers.reduce((a, b) => a + b, 0) / numbers.length;
        return (
          <div className="text-xs">
            <p className="text-gray-600">
              {numbers.length}/{total} rated · avg {Math.round(avg * 10) / 10}
            </p>
            <Stars count={Math.round(avg)} max={maxOf(config)} icon={iconOf(config)} />
          </div>
        );
      },
    },
  ],
});
