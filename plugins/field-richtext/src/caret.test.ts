import { describe, expect, it } from "vitest";
import { contrast, luminance, readableOn } from "./caret";

describe("readableOn", () => {
  it("puts dark text on a light tag and light text on a dark one", () => {
    expect(readableOn("#c3c322")).toBe("#000000"); // yellow
    expect(readableOn("#2222c3")).toBe("#ffffff"); // blue
    expect(readableOn("#ffffff")).toBe("#000000");
    expect(readableOn("#000000")).toBe("#ffffff");
  });

  it("is readable on any colour a person can be given", () => {
    // Every colour on a coarse grid of the whole cube, which is a superset of
    // whatever hue a user id hashes to.
    let worst = 21;
    for (let red = 0; red <= 255; red += 15) {
      for (let green = 0; green <= 255; green += 15) {
        for (let blue = 0; blue <= 255; blue += 15) {
          const hex = `#${[red, green, blue].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
          worst = Math.min(worst, contrast(hex, readableOn(hex)));
        }
      }
    }
    expect(worst).toBeGreaterThanOrEqual(4.5);
  });

  it("does not trust a colour that is not one", () => {
    expect(readableOn("hsl(210 70% 45%)")).toBe("#000000");
    expect(readableOn("")).toBe("#000000");
  });
});

describe("luminance", () => {
  it("is 0 for black and 1 for white", () => {
    expect(luminance("#000000")).toBe(0);
    expect(luminance("#ffffff")).toBeCloseTo(1, 5);
  });
});
