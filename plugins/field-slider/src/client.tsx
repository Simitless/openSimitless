import { defineClientPlugin } from "@simitless/plugin-sdk/client";
import { sliderBounds } from "./index";

export default defineClientPlugin({
  name: "@simitless/field-slider",
  fieldTypes: [
    {
      kind: "slider",
      ConfigEditor: ({ config, onChange }) => {
        const bounds = sliderBounds(config);
        const set = (key: "min" | "max" | "step") => (event: React.ChangeEvent<HTMLInputElement>) =>
          onChange({ ...config, [key]: event.target.valueAsNumber });
        return (
          <span className="flex items-center gap-2 text-sm">
            {(["min", "max", "step"] as const).map((key) => (
              <label key={key} className="flex items-center gap-1">
                <span className="text-gray-500">{key}</span>
                <input
                  className="w-16 rounded border px-1 py-0.5 text-right"
                  type="number"
                  value={bounds[key]}
                  onChange={set(key)}
                />
              </label>
            ))}
          </span>
        );
      },
      Input: ({ value, onChange, config }) => {
        const { min, max, step } = sliderBounds(config);
        const current = typeof value === "number" ? value : min;
        return (
          <span className="flex items-center gap-2">
            <input
              type="range"
              min={min}
              max={max}
              step={step}
              value={current}
              onChange={(event) => onChange(event.target.valueAsNumber)}
            />
            <span className="w-10 text-right tabular-nums text-sm">{current}</span>
          </span>
        );
      },
      Cell: ({ value, config }) => {
        if (typeof value !== "number") return <span />;
        const { min, max } = sliderBounds(config);
        const percent = max > min ? ((value - min) / (max - min)) * 100 : 0;
        return (
          <span className="flex items-center gap-2">
            <span className="h-1.5 w-16 rounded bg-gray-200">
              <span
                className="block h-1.5 rounded bg-blue-500"
                style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
              />
            </span>
            <span className="tabular-nums text-sm">{value}</span>
          </span>
        );
      },
    },
  ],
});
