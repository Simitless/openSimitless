import { contrastBetween, READY_THEMES, themeSchema } from "@simitless/plugin-sdk/theme";
import { describe, expect, it } from "vitest";
import { inkOn, mix, readable, themeCss, themeVariables } from "./appTheme";

/** Everything the screens write on each background, by the variable it comes from. */
function worst(vars: Record<string, string>, dark: boolean): string[] {
  const grounds = [
    "--theme-page",
    "--theme-panel",
    dark ? "--color-gray-800" : "--color-gray-50",
    dark ? "--color-gray-900" : "--color-gray-100",
  ];
  const inks = ["--theme-text", "--theme-soft", "--theme-muted", "--theme-link"];
  const pairs = inks.flatMap((ink) => grounds.map((ground) => [ink, ground]));
  pairs.push(
    ["--theme-on-main", "--theme-main"],
    ["--theme-on-main", "--theme-main-over"],
    ["--theme-on-accent", "--theme-accent"],
    ["--theme-on-accent", "--theme-accent-over"],
    // A chosen chip, and a dark button with white on it.
    ["--theme-accent-link", dark ? "--theme-panel" : "--color-indigo-50"],
    ["--color-blue-700", dark ? "--theme-panel" : "--color-blue-50"],
  );
  const all = pairs.map(([ink, ground]): [string, number] => [
    `${ink} on ${ground}`,
    contrastBetween(vars[ink as string] as string, vars[ground as string] as string),
  ]);
  all.push(["white on --theme-solid", contrastBetween("#ffffff", vars["--theme-solid"] as string)]);
  return all
    .filter(([, contrast]) => contrast < 4.5)
    .map(([pair, contrast]) => `${pair}: ${contrast.toFixed(2)}`);
}

describe("what a theme comes to (B180)", () => {
  it("can be read in every ready-made theme, in light and in dark", () => {
    for (const { name, main, theme } of READY_THEMES)
      for (const dark of [false, true])
        expect(worst(themeVariables(theme, main, dark), dark), `${name}, dark ${dark}`).toEqual([]);
  });

  it("can be read whatever was chosen", () => {
    const colours = ["#ffff00", "#ffffff", "#000000", "#ff0000", "#7f7f7f", "#00ff88", "#1a0033"];
    for (const main of colours)
      for (const text of colours)
        for (const page of ["#ffffff", "#ffe08a", "#cfe8cf"]) {
          const theme = themeSchema.parse({ accent: text, text, page });
          for (const dark of [false, true])
            expect(
              worst(themeVariables(theme, main, dark), dark),
              JSON.stringify({ main, text, page, dark }),
            ).toEqual([]);
        }
  });

  it("leaves a colour alone where it already reads", () => {
    expect(readable("#1d4ed8", ["#ffffff"], "#000000")).toBe("#1d4ed8");
    expect(readable("#facc15", ["#ffffff"], "#000000")).not.toBe("#facc15");
  });

  it("writes on a button in white where that reads, else in black", () => {
    expect(inkOn("#2563eb")).toBe("#ffffff");
    expect(inkOn("#facc15")).toBe("#000000");
  });

  it("sets the same variables in both modes and for every theme", () => {
    // One left out would be taken from whatever theme is around it.
    const names = (dark: boolean, at: number) => {
      const one = READY_THEMES[at] as (typeof READY_THEMES)[number];
      return Object.keys(themeVariables(one.theme, one.main, dark)).sort();
    };
    for (let at = 0; at < READY_THEMES.length; at++)
      for (const dark of [false, true]) expect(names(dark, at)).toEqual(names(false, 0));
  });

  it("keeps an edge on what is typed into when there are no borders", () => {
    const vars = themeVariables(themeSchema.parse({ border: "none" }), "#2563eb", false);
    expect(vars["--theme-line"]).toBe("transparent");
    expect(vars["--theme-edge"]).toMatch(/^#/);
  });

  it("is written for the page that wears it and for nothing else", () => {
    const css = themeCss(themeSchema.parse({}), "#2563eb");
    expect(css.match(/^[^\s}].*\{$/gm)).toEqual(["html.app-theme {", "html.app-theme.dark {"]);
    expect(css).not.toMatch(/url\(|@import|</);
  });

  it("mixes two colours", () => {
    expect(mix("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(mix("#123456", "#ffffff", 0)).toBe("#123456");
  });
});
