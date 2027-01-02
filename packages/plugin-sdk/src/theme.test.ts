import { describe, expect, it } from "vitest";
import {
  contrastBetween,
  DEFAULT_MAIN,
  mainOf,
  READY_THEMES,
  themeOf,
  themeSchema,
} from "./theme.js";

describe("a theme (B180)", () => {
  it("is complete from whatever was chosen", () => {
    const theme = themeSchema.parse({ corners: "round" });
    expect(theme).toMatchObject({ corners: "round", page: "#ffffff", font: "system" });
  });

  it("refuses what is not one of its choices", () => {
    for (const wrong of [
      { page: "red; } body { display: none" },
      { accent: "#12345" },
      { font: "https://fonts.example/x.css" },
      { corners: "12px" },
    ])
      expect(themeSchema.safeParse(wrong).success, JSON.stringify(wrong)).toBe(false);
  });

  it("drops what it does not know", () => {
    expect(themeSchema.parse({ css: "body{}" })).not.toHaveProperty("css");
  });

  it("refuses a dark background and says why", () => {
    const answer = themeSchema.safeParse({ page: "#1f2937" });
    expect(answer.success).toBe(false);
    expect(answer.error?.issues[0]?.message).toContain("dark mode is worked out");
  });

  it("is read from an app's settings, and is none when it cannot be", () => {
    expect(themeOf(null)).toBeNull();
    expect(themeOf({ brandColor: "#ff0000" })).toBeNull();
    expect(themeOf({ theme: { font: "gone" } })).toBeNull();
    expect(themeOf({ theme: {} })?.corners).toBe("normal");
  });

  it("takes its main colour from the app's brand colour", () => {
    expect(mainOf({ brandColor: "#ff0000" })).toBe("#ff0000");
    // Older settings could hold any CSS colour, which cannot be computed with.
    expect(mainOf({ brandColor: "tomato" })).toBe(DEFAULT_MAIN);
    expect(mainOf(null)).toBe(DEFAULT_MAIN);
  });

  it("comes ready-made a dozen times, each with a name of its own", () => {
    expect(READY_THEMES).toHaveLength(12);
    expect(new Set(READY_THEMES.map((one) => one.name)).size).toBe(12);
  });

  it("measures contrast as WCAG does", () => {
    expect(contrastBetween("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastBetween("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
  });
});
