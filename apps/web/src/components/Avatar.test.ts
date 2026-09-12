import { describe, expect, it } from "vitest";
import { hueOf, initialsOf } from "./Avatar";

describe("avatar helpers (B22)", () => {
  it("builds initials from first and last word", () => {
    expect(initialsOf("Ada Lovelace")).toBe("AL");
    expect(initialsOf("Ada")).toBe("A");
    expect(initialsOf("jean-pierre dupont")).toBe("JD");
    expect(initialsOf(null, "ada.lovelace@example.com")).toBe("AL");
    expect(initialsOf("", "")).toBe("-_-");
  });

  it("hue is deterministic and in range", () => {
    expect(hueOf("a@example.com")).toBe(hueOf("a@example.com"));
    for (const seed of ["a", "b@x.io", "long seed with words"]) {
      const hue = hueOf(seed);
      expect(hue).toBeGreaterThanOrEqual(0);
      expect(hue).toBeLessThan(360);
    }
  });
});
