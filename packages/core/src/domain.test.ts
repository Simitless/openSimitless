import { describe, expect, it } from "vitest";
import { ENTRY_HOLDING_KINDS, isEntryHoldingKind, OBJECT_KIND, PAGE_KIND } from "./domain";

describe("isEntryHoldingKind (M60 §types.kind widening)", () => {
  it("is true for tables and page containers, the two structural kinds", () => {
    expect(isEntryHoldingKind(OBJECT_KIND)).toBe(true);
    expect(isEntryHoldingKind(PAGE_KIND)).toBe(true);
  });

  it("is false for plugin field kinds", () => {
    expect(isEntryHoldingKind("text")).toBe(false);
    expect(isEntryHoldingKind("richtext")).toBe(false);
    expect(isEntryHoldingKind("number")).toBe(false);
  });

  it("ENTRY_HOLDING_KINDS carries exactly the two structural kinds", () => {
    expect([...ENTRY_HOLDING_KINDS].sort()).toEqual([OBJECT_KIND, PAGE_KIND].sort());
  });
});
