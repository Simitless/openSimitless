import { describe, expect, it } from "vitest";
import { registry } from "../../plugins";
import {
  applyConvertArgs,
  collectOptionItems,
  convertValue,
  emptyStats,
  MAX_SEEDED_OPTIONS,
  survivingConfig,
  tallyConversion,
} from "./convertKind";

const convert = (
  sourceKind: string,
  targetKind: string,
  value: unknown,
  sourceConfig: Record<string, unknown> = {},
  targetConfig: Record<string, unknown> = {},
) => convertValue(registry, sourceKind, sourceConfig, targetKind, targetConfig, value, "UTC");

describe("convertValue (M59 field-kind conversion)", () => {
  it("keeps values the target already accepts (same storage shape)", () => {
    expect(convert("text", "textblock", "hello")).toEqual({ value: "hello", lossy: false });
    expect(convert("number", "slider", 5, {}, { min: 0, max: 10 })).toEqual({
      value: 5,
      lossy: false,
    });
  });

  it("sanitises a value the target accepts as-is, as a write to it would", () => {
    // text → richtext has the same storage shape, so step 1 used to keep the
    // string verbatim — and richtext's validate checks only size, so HTML in
    // a text field became unsanitised rich text.
    expect(convert("text", "richtext", `<p>a</p><img src=x onerror="alert(1)">`)).toEqual({
      value: "<p>a</p>",
      lossy: false,
    });
  });

  it("round-trips through text when shapes differ", () => {
    // number → text: 12.5 becomes "12.5"
    const numberToText = convert("number", "text", 12.5);
    expect(numberToText.lossy).toBe(false);
    expect(numberToText.value).toBe("12.5");
    // text → number: "42" parses
    const textToNumber = convert("text", "number", "42");
    expect(textToNumber.lossy).toBe(false);
    expect(textToNumber.value).toBe(42);
  });

  it("drops what cannot survive, and says so", () => {
    expect(convert("text", "number", "not a number").lossy).toBe(true);
    expect(convert("text", "date", "yesterday-ish").lossy).toBe(true);
    expect(convert("text", "email", "not-an-email").lossy).toBe(true);
  });

  it("empty values are not lossy — there was nothing to lose", () => {
    expect(convert("text", "number", null)).toEqual({ value: null, lossy: false });
    expect(convert("text", "number", undefined)).toEqual({ value: null, lossy: false });
  });

  it("date and boolean round-trips work both ways", () => {
    expect(convert("date", "text", "2026-07-26").value).toContain("2026");
    const textToDate = convert("text", "date", "2026-07-26");
    expect(textToDate.lossy).toBe(false);
    expect(textToDate.value).toBe("2026-07-26");
    const checkboxToText = convert("checkbox", "text", true);
    expect(checkboxToText.lossy).toBe(false);
  });

  it("select targets accept values once options are seeded", () => {
    // Without options every value drops; with the seeded list they convert.
    expect(convert("text", "dropdownselect", "High").lossy).toBe(true);
    expect(convert("text", "dropdownselect", "High", {}, { options: ["High", "Low"] })).toEqual({
      value: "High",
      lossy: false,
    });
    // tags → categoriestags: the array passes as-is against seeded options.
    expect(convert("tags", "categoriestags", ["a", "b"], {}, { options: ["a", "b"] }).lossy).toBe(
      false,
    );
  });

  it("collectOptionItems gathers distinct trimmed items, split for multi kinds", () => {
    const seed = new Set<string>();
    collectOptionItems(seed, registry, "text", {}, "High", false, "UTC");
    collectOptionItems(seed, registry, "text", {}, "High", false, "UTC"); // duplicate
    collectOptionItems(seed, registry, "text", {}, "  Low  ", false, "UTC");
    collectOptionItems(seed, registry, "text", {}, null, false, "UTC");
    expect([...seed].sort()).toEqual(["High", "Low"]);

    const multi = new Set<string>();
    collectOptionItems(multi, registry, "tags", {}, ["red", "blue"], true, "UTC");
    expect([...multi].sort()).toEqual(["blue", "red"]);

    const capped = new Set<string>();
    for (let i = 0; i < MAX_SEEDED_OPTIONS + 50; i++) {
      collectOptionItems(capped, registry, "text", {}, `v${i}`, false, "UTC");
    }
    expect(capped.size).toBe(MAX_SEEDED_OPTIONS);
  });

  it("tallyConversion aggregates rows and caps samples", () => {
    const stats = emptyStats();
    tallyConversion(stats, null, { value: null, lossy: false }); // empty row ignored
    for (let i = 0; i < 8; i++) {
      tallyConversion(stats, String(i), { value: i, lossy: false });
    }
    tallyConversion(stats, "bad", { value: null, lossy: true });
    expect(stats.withValue).toBe(9);
    expect(stats.converted).toBe(8);
    expect(stats.dropped).toBe(1);
    expect(stats.samples).toHaveLength(5);
  });
});

describe("applyConvertArgs (M59 P2, legacy format/joint/radix)", () => {
  it("decimal comma with thousands separators", () => {
    expect(applyConvertArgs("1 234,56", { decimalComma: true })).toBe("1234.56");
    expect(applyConvertArgs("1.234,56", { decimalComma: true })).toBe("1234.56");
    expect(applyConvertArgs("12 345", { decimalComma: true })).toBe("12345");
    expect(applyConvertArgs("already 1.5", { decimalComma: true })).toBe("already 1.5");
  });

  it("custom separator normalises to comma lists", () => {
    expect(applyConvertArgs("a | b | c", { separator: "|" })).toBe("a, b, c");
    expect(applyConvertArgs("a;b", { separator: ";" })).toBe("a, b");
    expect(applyConvertArgs("no separator here", { separator: "|" })).toBe("no separator here");
  });

  it("radix parses whole numbers into base 10, refusing out-of-base digits", () => {
    expect(applyConvertArgs("ff", { radix: 16 })).toBe("255");
    expect(applyConvertArgs("-101", { radix: 2 })).toBe("-5");
    expect(applyConvertArgs("129", { radix: 8 })).toBe("129"); // 9 not octal → untouched
    expect(applyConvertArgs("zz", { radix: 16 })).toBe("zz");
  });

  it("no args or empty args → identity", () => {
    expect(applyConvertArgs("x, y", undefined)).toBe("x, y");
    expect(applyConvertArgs("1,5", {})).toBe("1,5");
  });
});

describe("survivingConfig (which generic options a kind conversion keeps)", () => {
  it("carries every generic key present, dropping kind-specific ones", () => {
    expect(
      survivingConfig({
        required: true,
        unique: true,
        pattern: "^[A-Z]+$",
        requiredIf: [{ fieldId: "f-a", op: "notEmpty" }],
        readOnly: true,
        indexed: true,
        defaultValue: "x",
        acl: { write: "admin" },
        // Kind-specific: a select field's own option list — must not survive.
        options: ["a", "b"],
      }),
    ).toEqual({
      required: true,
      unique: true,
      pattern: "^[A-Z]+$",
      requiredIf: [{ fieldId: "f-a", op: "notEmpty" }],
      readOnly: true,
      indexed: true,
      defaultValue: "x",
      acl: { write: "admin" },
    });
  });

  it("omits keys the source never set, rather than carrying them as undefined", () => {
    expect(survivingConfig({ required: true })).toEqual({ required: true });
    expect(survivingConfig({})).toEqual({});
  });
});
