import { describe, expect, it } from "vitest";
import { fieldLayout, SPAN_CLASS } from "./fieldLayout";

describe("fieldLayout", () => {
  it("is half a row unless told otherwise", () => {
    expect(fieldLayout({ kind: "text", config: {} })).toEqual({ width: "half", section: null });
    expect(fieldLayout({ kind: "number", config: null }).width).toBe("half");
  });

  it("gives prose the whole row by default, and lets a maker take it back", () => {
    expect(fieldLayout({ kind: "textblock", config: {} }).width).toBe("full");
    expect(fieldLayout({ kind: "richtext", config: {} }).width).toBe("full");
    expect(fieldLayout({ kind: "textblock", config: { width: "half" } }).width).toBe("half");
  });

  it("takes the width a maker set", () => {
    expect(fieldLayout({ kind: "text", config: { width: "full" } }).width).toBe("full");
    expect(fieldLayout({ kind: "text", config: { width: "third" } }).width).toBe("third");
  });

  it("ignores a width that is not one of the three", () => {
    // Legacy's 1–12, an import's guess, a typo — all read as "not set".
    for (const width of [6, "12", "wide", "", null]) {
      expect(fieldLayout({ kind: "text", config: { width } }).width).toBe("half");
    }
  });

  it("reads a section heading, and treats blank as none", () => {
    expect(fieldLayout({ kind: "text", config: { section: " Delivery " } }).section).toBe(
      "Delivery",
    );
    expect(fieldLayout({ kind: "text", config: { section: "   " } }).section).toBeNull();
    expect(fieldLayout({ kind: "text", config: { section: 3 } }).section).toBeNull();
  });

  it("has a class for every width, and three thirds or two halves fill the six columns", () => {
    expect(SPAN_CLASS.third).toContain("col-span-2");
    expect(SPAN_CLASS.half).toContain("col-span-3");
    expect(SPAN_CLASS.full).toContain("col-span-6");
  });
});
