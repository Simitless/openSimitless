import { describe, expect, it } from "vitest";
import { gravatarUrl, hueOf, initialsOf } from "./Avatar";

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

  it("gravatar URL uses the SHA-256 of the normalised email with d=404", async () => {
    // Known vector: sha256("test@example.com")
    const url = await gravatarUrl("  Test@Example.COM ", 128);
    expect(url).toBe(
      "https://www.gravatar.com/avatar/973dfe463ec85785f5f95af5ba3906eedb2d931c24e69824a89ea65dba4e813b?d=404&s=128",
    );
  });
});
