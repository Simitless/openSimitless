import { describe, expect, it } from "vitest";
import { registry } from "../../plugins";
import { convertValue, emptyStats, tallyConversion } from "./convertKind";

const convert = (
  sourceKind: string,
  targetKind: string,
  value: unknown,
  sourceConfig: Record<string, unknown> = {},
  targetConfig: Record<string, unknown> = {},
) => convertValue(registry, sourceKind, sourceConfig, targetKind, targetConfig, value);

describe("convertValue (M59 field-kind conversion)", () => {
  it("keeps values the target already accepts (same storage shape)", () => {
    expect(convert("text", "textblock", "hello")).toEqual({ value: "hello", lossy: false });
    expect(convert("number", "slider", 5, {}, { min: 0, max: 10 })).toEqual({
      value: 5,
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
