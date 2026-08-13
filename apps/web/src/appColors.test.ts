import { describe, expect, it } from "vitest";
import { appColorsCss, appColorVariables, contrastOf, isLightColor } from "./appColors";

describe("appColors (B16, legacy appColorsDefinition port)", () => {
  it("contrast follows the legacy YIQ-175 rule", () => {
    expect(contrastOf("#ffffff")).toBe("black");
    expect(contrastOf("#000000")).toBe("white");
    expect(contrastOf("#2563eb")).toBe("white"); // the default brand blue
    expect(isLightColor("#ffff00")).toBe(true); // yellow is light despite saturation
  });

  it("generates the full legacy variable set from one colour", () => {
    const variables = appColorVariables("#2563eb");
    // base + l1..l6 + d1..d6, each with 5 variants = 65 variables.
    expect(Object.keys(variables)).toHaveLength(65);
    expect(variables["--app-color"]).toBe("#2563eb");
    expect(variables["--app-color-contrast"]).toBe("white");
    for (const name of [
      "--app-color-complement",
      "--app-color-splitcomplement",
      "--app-color-highlight",
      "--app-color-l1",
      "--app-color-l6-contrast",
      "--app-color-d6-highlight",
    ]) {
      expect(variables[name], name).toBeTruthy();
    }
    // Complement of pure red is pure cyan.
    expect(appColorVariables("#ff0000")["--app-color-complement"]).toBe("#00ffff");
  });

  it("lighten steps get monotonically lighter until they clamp", () => {
    const variables = appColorVariables("#2563eb");
    const luminance = (hex: string) => {
      const v = hex.replace("#", "");
      return (
        Number.parseInt(v.slice(0, 2), 16) * 299 +
        Number.parseInt(v.slice(2, 4), 16) * 587 +
        Number.parseInt(v.slice(4, 6), 16) * 114
      );
    };
    for (let i = 1; i < 6; i++) {
      expect(
        luminance(variables[`--app-color-l${i + 1}`]!),
        `l${i + 1} lighter than l${i}`,
      ).toBeGreaterThanOrEqual(luminance(variables[`--app-color-l${i}`]!));
      expect(
        luminance(variables[`--app-color-d${i + 1}`]!),
        `d${i + 1} darker than d${i}`,
      ).toBeLessThanOrEqual(luminance(variables[`--app-color-d${i}`]!));
    }
  });

  it("handles short hex, rejects garbage, scopes the stylesheet", () => {
    expect(appColorVariables("#abc")["--app-color"]).toBe("#aabbcc");
    expect(appColorVariables("not-a-colour")).toEqual({});
    expect(appColorsCss("not-a-colour")).toBe("");
    const css = appColorsCss("#2563eb");
    expect(css).toContain(".app-brand {");
    expect(css).toContain("--app-color-l3-contrast:");
    expect(css, "no unscoped selectors").not.toMatch(/^\s*:root/m);
  });
});
