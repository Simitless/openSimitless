import { describe, expect, it } from "vitest";
import { registry } from "../plugins";

/** M11b save-time transforms, exercised through the plugin registry the
 * way prepareEntryData applies them on every write. */
describe("save-time transforms (M11b)", () => {
  const text = registry.getFieldType("text")!;
  const number = registry.getFieldType("number")!;

  it("text: uppercase / slug / trim", () => {
    expect(text.normalize?.("abc-12é", { transform: "uppercase" })).toBe("ABC-12É");
    expect(text.normalize?.("Crème Brûlée!", { transform: "slug" })).toBe("creme-brulee");
    expect(text.normalize?.("  padded  ", { transform: "trim" })).toBe("padded");
    expect(text.normalize?.("unchanged", {})).toBe("unchanged");
  });

  it("number: round with precision / floor / abs", () => {
    expect(number.normalize?.(3.14159, { transform: "round", precision: 2 })).toBe(3.14);
    expect(number.normalize?.(3.9, { transform: "floor" })).toBe(3);
    expect(number.normalize?.(-5, { transform: "abs" })).toBe(5);
    expect(number.normalize?.(1.5, {})).toBe(1.5);
  });

  it("ignores values of the wrong shape", () => {
    expect(text.normalize?.(42 as never, { transform: "uppercase" })).toBe(42);
    expect(number.normalize?.("x" as never, { transform: "round" })).toBe("x");
  });
});
