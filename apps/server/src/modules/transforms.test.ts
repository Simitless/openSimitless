import { describe, expect, it } from "vitest";
import { registry } from "../plugins";

/** M11b save-time transforms, exercised through the plugin registry the
 * way prepareEntryData applies them on every write. */
describe("save-time transforms (M11b)", () => {
  const text = registry.getFieldType("text")!;
  const number = registry.getFieldType("number")!;

  it("text: uppercase / slug / trim", () => {
    expect(text.normalize?.("abc-12é", { transform: "uppercase" }, { zone: "UTC" })).toBe(
      "ABC-12É",
    );
    expect(text.normalize?.("Crème Brûlée!", { transform: "slug" }, { zone: "UTC" })).toBe(
      "creme-brulee",
    );
    expect(text.normalize?.("  padded  ", { transform: "trim" }, { zone: "UTC" })).toBe("padded");
    expect(text.normalize?.("unchanged", {}, { zone: "UTC" })).toBe("unchanged");
  });

  it("number: round with precision / floor / abs", () => {
    expect(number.normalize?.(3.14159, { transform: "round", precision: 2 }, { zone: "UTC" })).toBe(
      3.14,
    );
    expect(number.normalize?.(3.9, { transform: "floor" }, { zone: "UTC" })).toBe(3);
    expect(number.normalize?.(-5, { transform: "abs" }, { zone: "UTC" })).toBe(5);
    expect(number.normalize?.(1.5, {}, { zone: "UTC" })).toBe(1.5);
  });

  it("ignores values of the wrong shape", () => {
    expect(text.normalize?.(42 as never, { transform: "uppercase" }, { zone: "UTC" })).toBe(42);
    expect(number.normalize?.("x" as never, { transform: "round" }, { zone: "UTC" })).toBe("x");
  });
});
