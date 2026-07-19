import {
  definePlugin,
  invalid,
  valid,
  type FieldConfig,
  type FieldValue,
} from "@simitless/plugin-sdk";

export interface SliderConfig extends FieldConfig {
  min?: number;
  max?: number;
  step?: number;
}

export function sliderBounds(config: SliderConfig): { min: number; max: number; step: number } {
  return {
    min: typeof config.min === "number" ? config.min : 0,
    max: typeof config.max === "number" ? config.max : 100,
    step: typeof config.step === "number" && config.step > 0 ? config.step : 1,
  };
}

export default definePlugin({
  name: "@simitless/field-slider",
  version: "0.1.0",
  fieldTypes: [
    {
      kind: "slider",
      name: "Slider",
      operators: ["eq", "neq", "gt", "gte", "lt", "lte", "between", "empty", "notEmpty"],
      validate(value: FieldValue, config: SliderConfig) {
        if (typeof value !== "number" || !Number.isFinite(value))
          return invalid("expected a number");
        const { min, max } = sliderBounds(config);
        if (value < min || value > max) return invalid(`must be between ${min} and ${max}`);
        return valid;
      },
      normalize(value, config: SliderConfig) {
        if (typeof value !== "number") return value;
        const { min, max } = sliderBounds(config);
        return Math.min(max, Math.max(min, value));
      },
      deserialize(raw) {
        const parsed = Number(raw);
        return Number.isFinite(parsed) ? parsed : null;
      },
      toText(value) {
        return typeof value === "number" ? String(value) : "";
      },
    },
  ],
});
