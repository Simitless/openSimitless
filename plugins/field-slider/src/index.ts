import { defineFieldType, definePlugin, invalid, valid } from "@simitless/plugin-sdk";
import { z } from "zod";

const config = z.object({
  min: z.number().optional(),
  max: z.number().optional(),
  step: z.number().optional(),
});

export type SliderConfig = z.infer<typeof config>;

/**
 * Bounds with the defaults applied.
 *
 * Takes a loose shape on purpose: the config editor on the client hands over
 * whatever the maker has typed so far, which is not yet a parsed
 * {@link SliderConfig} — so the `typeof` checks stay here, where the input
 * really is unknown, rather than being duplicated on the server side where the
 * schema has already done the work.
 */
export function sliderBounds(config: Record<string, unknown>): {
  min: number;
  max: number;
  step: number;
} {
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
    defineFieldType({
      kind: "slider",
      name: "Slider",
      operators: ["eq", "neq", "gt", "gte", "lt", "lte", "between", "empty", "notEmpty"],
      config,
      value: z.number({ error: "expected a number" }).finite({ error: "expected a number" }),
      validate(value, config) {
        const { min, max } = sliderBounds(config);
        return value < min || value > max ? invalid(`must be between ${min} and ${max}`) : valid;
      },
      normalize(value, config) {
        const { min, max } = sliderBounds(config);
        return Math.min(max, Math.max(min, value));
      },
      deserialize(raw) {
        const parsed = Number(raw);
        return Number.isFinite(parsed) ? parsed : null;
      },
      toText(value) {
        return String(value);
      },
    }),
  ],
});
