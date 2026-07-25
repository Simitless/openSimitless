import { describe, expect, it } from "vitest";
import { prefixTsquery } from "./tsquery";

describe("prefixTsquery", () => {
  it("emits prefix lexemes joined with &", () => {
    expect(prefixTsquery("Tomat")).toBe("tomat:*");
    expect(prefixTsquery("red tom")).toBe("red:* & tom:*");
  });

  it("strips operators/punctuation so to_tsquery input is always valid", () => {
    expect(prefixTsquery("a & b | c")).toBe("a:* & b:* & c:*");
    expect(prefixTsquery("café :* !")).toBe("café:*");
  });

  it("returns null when there is no usable token", () => {
    expect(prefixTsquery("")).toBeNull();
    expect(prefixTsquery("  :* & ")).toBeNull();
  });
});
