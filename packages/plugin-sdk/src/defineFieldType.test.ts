import { describe, expect, it } from "vitest";
import { z } from "zod";
import { defineFieldType } from "./defineFieldType.js";

/**
 * The checks DESIGN-FIELD-TYPES.md §8 asks for, plus what the adapter has to
 * guarantee for a plugin to be migrated without the host noticing.
 *
 * The type-level ones are `@ts-expect-error`, which is an assertion `tsc` runs:
 * if the error stops happening the build fails, so "a mistyped config key is a
 * compile error" cannot quietly stop being true.
 */

const number = defineFieldType({
  kind: "number",
  name: "Number",
  operators: ["eq", "gt"],
  config: z.object({ min: z.number().optional(), integer: z.boolean().optional() }),
  value: z.number().finite(),
  validate(value, config) {
    // Both parameters are inferred: `value` is number, `config.min` is
    // number | undefined. Neither is annotated here, which is the point.
    return config.min !== undefined && value < config.min
      ? { ok: false, message: `must be >= ${config.min}` }
      : { ok: true };
  },
  normalize(value, config) {
    return config.integer ? Math.round(value) : value;
  },
  toText(value) {
    return value.toFixed(2);
  },
});

describe("inference", () => {
  it("types the hooks from the schemas, with no annotations", () => {
    defineFieldType({
      kind: "sample",
      name: "Sample",
      operators: ["eq"],
      config: z.object({ suffix: z.string() }),
      value: z.string(),
      validate(value, config) {
        // Both are real types rather than `unknown`: string methods resolve.
        return value.endsWith(config.suffix) ? { ok: true } : { ok: false, message: "no" };
      },
    });
  });

  it("rejects a mistyped config key at compile time", () => {
    defineFieldType({
      kind: "sample",
      name: "Sample",
      operators: ["eq"],
      config: z.object({ min: z.number().optional() }),
      value: z.number(),
      validate(_value, config) {
        // @ts-expect-error `minimum` is not a key of this config (design §4).
        void config.minimum;
        return { ok: true };
      },
    });
  });

  it("rejects a value method the schema does not support", () => {
    defineFieldType({
      kind: "sample",
      name: "Sample",
      operators: ["eq"],
      config: z.object({}),
      value: z.number(),
      validate(value) {
        // @ts-expect-error a number has no string methods (design §4, TS2339).
        void value.toUpperCase();
        return { ok: true };
      },
    });
  });
});

describe("the parse boundary", () => {
  it("rejects a value of the wrong type without the plugin writing a guard", () => {
    // The 41 hand-written `typeof value !== "number"` narrowings this replaces.
    const result = number.validate("12", {});
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.message).toMatch(/expected number/);
  });

  it("still applies the plugin's own rules once the type is earned", () => {
    expect(number.validate(3, { min: 5 })).toEqual({ ok: false, message: "must be >= 5" });
    expect(number.validate(7, { min: 5 })).toEqual({ ok: true });
  });

  it("rejects a value the schema refines away", () => {
    // `.finite()` is part of the declaration, so Infinity is rejected by the
    // schema rather than by a hand-written Number.isFinite check.
    expect(number.validate(Number.POSITIVE_INFINITY, {}).ok).toBe(false);
  });

  it("reports an unreadable config instead of silently applying none of it", () => {
    // Today a config the plugin cannot read applies no rules at all and says
    // nothing. `min: "five"` can reach a field through the API or a restore.
    const result = number.validate(3, { min: "five" });
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.message).toMatch(/configuration is invalid/);
  });
});

describe("hooks that must not throw on a bad value", () => {
  it("hands normalize's input back untouched when it does not parse", () => {
    // Normalize runs before validation, so an unparseable value here is not an
    // error — it is the one validate is about to report.
    expect(number.normalize?.("nope", {}, { zone: "UTC" })).toBe("nope");
  });

  it("degrades toText to empty rather than throwing", () => {
    // §10 Q4: a read of a bad value must return something renderable. One
    // unparseable row must not take down an export or the search index.
    expect(number.toText?.("nope", {}, { zone: "UTC" })).toBe("");
    expect(number.toText?.(3, {}, { zone: "UTC" })).toBe("3.00");
  });
});

describe("config-derived values (design §3b)", () => {
  const select = defineFieldType({
    kind: "select",
    name: "Select",
    operators: ["eq"],
    config: z.object({ multiple: z.boolean().optional() }),
    // The shape depends on this field's own config, so the schema is a
    // function of it and stays exact at runtime and in the types.
    value: (config) => (config.multiple ? z.array(z.string()) : z.string()) as z.ZodType,
  });

  it("checks against the schema the config selects", () => {
    expect(select.validate("a", { multiple: false }).ok).toBe(true);
    expect(select.validate(["a", "b"], { multiple: true }).ok).toBe(true);
    expect(select.validate("a", { multiple: true }).ok).toBe(false);
    expect(select.validate(["a"], { multiple: false }).ok).toBe(false);
  });

  it("exposes the resolved schema, which the later Cell work needs", () => {
    expect(select.valueSchemaFor({ multiple: true }).safeParse(["a"]).success).toBe(true);
    expect(select.valueSchemaFor({ multiple: false }).safeParse(["a"]).success).toBe(false);
  });
});

describe("what the registry receives", () => {
  it("is an ordinary field-type plugin, so old and new can sit side by side", () => {
    // Design §7: one plugin per commit, and the host takes both unchanged.
    expect(number.kind).toBe("number");
    expect(number.name).toBe("Number");
    expect(number.operators).toContain("eq");
    expect(typeof number.validate).toBe("function");
  });

  it("attaches only the hooks the author declared", () => {
    // The host branches on their presence, so synthesising no-ops would change
    // behaviour rather than preserve it.
    const bare = defineFieldType({
      kind: "bare",
      name: "Bare",
      operators: ["eq"],
      config: z.object({}),
      value: z.string(),
    });
    expect(bare.normalize).toBeUndefined();
    expect(bare.toText).toBeUndefined();
    expect(bare.deserialize).toBeUndefined();
    expect(bare.validate("x", {})).toEqual({ ok: true });
  });
});
