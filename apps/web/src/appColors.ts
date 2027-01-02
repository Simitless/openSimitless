/**
 * B16 per-app brand theming, ported from the legacy platform's
 * `components/client/appColorsDefinition.js` + `tools/contrastColor.js`
 * (owner-authorized copy): ONE brand colour generates a full CSS
 * custom-property palette — contrast, complement, split-complement,
 * highlight, plus 6 lighten and 6 darken steps (0.15 apart) each with its
 * own variants. The colour math replaces the Chromath dependency with the
 * same operations in ~60 lines.
 *
 * Variable names are kept identical to legacy (`--app-color`,
 * `--app-color-l3-contrast`, …) so custom CSS written against the old
 * platform keeps working.
 */

import { contrastOf, isLightColor } from "@simitless/plugin-sdk/client";

const STEP = 0.15;

// ---- colour math (Chromath replacement) -----------------------------------

function parseHex(color: string): [number, number, number] | null {
  const hex = color.trim().replace("#", "");
  const full =
    hex.length === 3
      ? hex
          .split("")
          .map((c) => c + c)
          .join("")
      : hex;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  return [
    Number.parseInt(full.slice(0, 2), 16),
    Number.parseInt(full.slice(2, 4), 16),
    Number.parseInt(full.slice(4, 6), 16),
  ];
}

function toHex([r, g, b]: [number, number, number]): string {
  const channel = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, "0");
  return `#${channel(r)}${channel(g)}${channel(b)}`;
}

function rgbToHsl([r, g, b]: [number, number, number]): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
  else if (max === gn) h = ((bn - rn) / d + 2) / 6;
  else h = ((rn - gn) / d + 4) / 6;
  return [h, s, l];
}

function hslToRgb([h, s, l]: [number, number, number]): [number, number, number] {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channel = (t0: number) => {
    let t = t0;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [channel(h + 1 / 3) * 255, channel(h) * 255, channel(h - 1 / 3) * 255];
}

function withHsl(
  rgb: [number, number, number],
  change: (hsl: [number, number, number]) => [number, number, number],
): [number, number, number] {
  return hslToRgb(change(rgbToHsl(rgb)));
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Chromath.lighten/darken: shift HSL lightness by the ratio. */
const lighten = (rgb: [number, number, number], ratio: number) =>
  withHsl(rgb, ([h, s, l]) => [h, s, clamp01(l + ratio)]);
const darken = (rgb: [number, number, number], ratio: number) =>
  withHsl(rgb, ([h, s, l]) => [h, s, clamp01(l - ratio)]);
/** Rotate the hue by `degrees`. */
const hueShift = (rgb: [number, number, number], degrees: number) =>
  withHsl(rgb, ([h, s, l]) => [(h + degrees / 360 + 1) % 1, s, l]);

// ---- legacy contrast rule --------------------------------------------------

/**
 * Re-exported from the SDK, where the rule now lives so a plugin drawing a
 * coloured chip reaches the same verdict this palette does. Kept exported
 * from here too: the brand palette below is this module's subject, and the
 * app's callers of the rule should not have to know it came from elsewhere.
 */
export { contrastOf, isLightColor };

// ---- palette ---------------------------------------------------------------

/**
 * The full variable map for one brand colour — same names and derivations
 * as `defineAppColors`: base + complement (180°) + split-complement (150°)
 * + highlight (210°), then l1–l6 / d1–d6 lightness steps, each with its
 * own contrast/complement/split-complement/highlight.
 */
export function appColorVariables(color: string): Record<string, string> {
  const rgb = parseHex(color);
  if (!rgb) return {};
  const variantsOf = (base: [number, number, number], prefix: string) => ({
    [prefix]: toHex(base),
    [`${prefix}-contrast`]: contrastOf(toHex(base)),
    [`${prefix}-complement`]: toHex(hueShift(base, 180)),
    [`${prefix}-splitcomplement`]: toHex(hueShift(base, 150)),
    [`${prefix}-highlight`]: toHex(hueShift(base, 210)),
  });
  const variables: Record<string, string> = { ...variantsOf(rgb, "--app-color") };
  for (let i = 1; i * STEP < 1; i++) {
    Object.assign(variables, variantsOf(lighten(rgb, i * STEP), `--app-color-l${i}`));
    Object.assign(variables, variantsOf(darken(rgb, i * STEP), `--app-color-d${i}`));
  }
  return variables;
}

/**
 * Scoped stylesheet applying the palette inside `.app-brand`. The variables
 * are all there for custom CSS (same names as legacy); the shipped rules
 * are deliberately few — accent overrides for the platform's primary
 * action/link utility classes so the app visibly "wears" its colour without
 * fighting every Tailwind utility. Without `rules` it is the variables only,
 * for an app whose theme already colours the page (B180).
 */
export function appColorsCss(color: string, rules = true): string {
  const variables = appColorVariables(color);
  if (Object.keys(variables).length === 0) return "";
  const lines = Object.entries(variables)
    .map(([name, value]) => `${name}: ${value};`)
    .join("\n  ");
  const palette = `.app-brand {
  ${lines}
}`;
  if (!rules) return palette;
  return `${palette}
.app-brand .bg-blue-600, .app-brand .bg-indigo-600 {
  background-color: var(--app-color) !important;
  color: var(--app-color-contrast) !important;
}
.app-brand .text-blue-600, .app-brand .text-indigo-700 {
  color: var(--app-color-d2) !important;
}
.app-brand .border-indigo-400 {
  border-color: var(--app-color-l2) !important;
}`;
}
