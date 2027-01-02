/**
 * B180 — a theme, as the values the screens are drawn with.
 *
 * The screens are written with Tailwind utilities, and those read colours,
 * corners, spacing and fonts from CSS variables. So a theme is another set of
 * values for the same variables, and no screen knows that there are themes.
 * What a utility writes by hand, or takes from the colour of the text, is in
 * `styles.css` under `.app-theme`.
 *
 * Pure: the gallery, the builder and the app itself all draw from here.
 */

import {
  type AppTheme,
  contrastBetween,
  READY_THEMES,
  type ThemeFont,
} from "@simitless/plugin-sdk/theme";

// ---- colours ----------------------------------------------------------------

const channels = (color: string) =>
  [1, 3, 5].map((at) => Number.parseInt(color.slice(at, at + 2), 16));

/** `amount` of `b` in `a`, from 0 to 1. */
export function mix(a: string, b: string, amount: number): string {
  const other = channels(b);
  return `#${channels(a)
    .map((value, at) => Math.round(value + ((other[at] ?? 0) - value) * amount))
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")}`;
}

/**
 * `color`, moved towards `end` until it reads on all of `grounds`.
 *
 * Corrected rather than refused: a maker choosing a pale brand colour means
 * it, and wants the links of their app to be that colour as far as they can.
 */
export function readable(color: string, grounds: string[], end: string, least = 4.5): string {
  for (let step = 0; step < 20; step++) {
    const tried = mix(color, end, step / 20);
    if (grounds.every((ground) => contrastBetween(tried, ground) >= least)) return tried;
  }
  return end;
}

/** What is written on a filled button: white where it reads, else whichever reads best. */
export const inkOn = (color: string) =>
  contrastBetween("#ffffff", color) >= 4.5 ||
  contrastBetween("#ffffff", color) >= contrastBetween("#000000", color)
    ? "#ffffff"
    : "#000000";

type Shades = Record<50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 | 950, string>;

const named = (name: string, shades: Shades) =>
  Object.fromEntries(Object.entries(shades).map(([at, value]) => [`--color-${name}-${at}`, value]));

interface Grounds {
  page: string;
  panel: string;
  text: string;
  dark: boolean;
}

/** The greys: everything between the panel and the text. */
function greys({ page, panel, text, dark }: Grounds): Shades {
  const at = (amount: number) => mix(panel, text, amount);
  if (dark) {
    // In dark mode the screens take their surfaces from the dark end, and
    // their text from the light one.
    const grounds = [page, panel, at(0.1)];
    return {
      50: text,
      100: at(0.94),
      200: at(0.88),
      300: readable(at(0.78), grounds, text),
      400: readable(at(0.62), grounds, text),
      500: readable(at(0.55), grounds, text),
      600: at(0.26),
      700: at(0.16),
      800: panel,
      900: page,
      950: mix(page, "#000000", 0.3),
    };
  }
  const grounds = [page, panel, at(0.06)];
  return {
    50: at(0.03),
    100: at(0.06),
    200: at(0.12),
    300: at(0.22),
    // Left pale, as it is everywhere: it is for what is not to be read.
    400: at(0.45),
    500: readable(at(0.6), grounds, text),
    600: readable(at(0.7), grounds, text),
    700: at(0.82),
    800: at(0.9),
    900: text,
    950: text,
  };
}

/** One colour, from a tint for a background to a shade for text on that tint. */
function shadesOf(color: string, { page, panel, text, dark }: Grounds): Shades {
  const tint = (amount: number) => mix(panel, color, amount);
  const end = dark ? "#ffffff" : "#000000";
  // On a tint of itself, as a chosen chip is, and on the palest greys too.
  const grounds = [page, panel, tint(0.08), tint(0.15), mix(panel, text, 0.06)];
  const link = readable(color, grounds, end);
  const further = (amount: number) => mix(link, end, amount);
  if (dark)
    return {
      50: further(0.85),
      100: further(0.75),
      200: further(0.6),
      300: further(0.4),
      400: further(0.15),
      500: color,
      600: link,
      700: further(0.15),
      800: tint(0.5),
      900: tint(0.35),
      950: tint(0.15),
    };
  return {
    50: tint(0.08),
    100: tint(0.15),
    200: tint(0.28),
    300: tint(0.42),
    400: tint(0.65),
    500: color,
    600: link,
    700: further(0.15),
    800: further(0.3),
    900: further(0.45),
    950: further(0.65),
  };
}

// ---- fonts ------------------------------------------------------------------

const EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"';
const SANS = `ui-sans-serif, system-ui, sans-serif, ${EMOJI}`;
const SERIF = `ui-serif, Georgia, Cambria, "Times New Roman", serif, ${EMOJI}`;
const MONO = `ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace, ${EMOJI}`;

/**
 * Each font, and how its files are fetched: only when an app wears it. They
 * come with the build, so a self-hosted instance with no way out to the
 * internet has them too.
 */
export const FONTS: Record<
  ThemeFont,
  { label: string | null; stack: string; load?: () => Promise<unknown> }
> = {
  // No label: these three are described, in the reader's language.
  system: { label: null, stack: SANS },
  serif: { label: null, stack: SERIF },
  mono: { label: null, stack: MONO },
  inter: {
    label: "Inter",
    stack: `"Inter Variable", ${SANS}`,
    load: () => import("@fontsource-variable/inter"),
  },
  nunito: {
    label: "Nunito",
    stack: `"Nunito Variable", ${SANS}`,
    load: () => import("@fontsource-variable/nunito"),
  },
  grotesk: {
    label: "Space Grotesk",
    stack: `"Space Grotesk Variable", ${SANS}`,
    load: () => import("@fontsource-variable/space-grotesk"),
  },
  atkinson: {
    label: "Atkinson Hyperlegible",
    stack: `"Atkinson Hyperlegible Next Variable", ${SANS}`,
    load: () => import("@fontsource-variable/atkinson-hyperlegible-next"),
  },
  "source-serif": {
    label: "Source Serif",
    stack: `"Source Serif 4 Variable", ${SERIF}`,
    load: () => import("@fontsource-variable/source-serif-4"),
  },
  lora: {
    label: "Lora",
    stack: `"Lora Variable", ${SERIF}`,
    load: () => import("@fontsource-variable/lora"),
  },
};

/** Fetch what a theme is written in. A font that cannot be had is the next in its stack. */
export function loadFonts(themes: Pick<AppTheme, "font" | "titleFont">[]): void {
  for (const font of new Set(themes.flatMap((theme) => [theme.font, theme.titleFont])))
    void FONTS[font].load?.().catch(() => {});
}

export const loadReadyFonts = () => loadFonts(READY_THEMES.map((one) => one.theme));

// ---- the rest ---------------------------------------------------------------

/** In rem: a plain `rounded`, `rounded-lg`, and `rounded-xl` and up. */
const CORNERS: Record<AppTheme["corners"], [number, number, number]> = {
  square: [0, 0, 0],
  slight: [0.125, 0.1875, 0.25],
  normal: [0.25, 0.5, 0.75],
  round: [0.5, 1, 1.25],
};
const SPACING: Record<AppTheme["spacing"], number> = { compact: 0.21, normal: 0.25, roomy: 0.29 };
const SIZE: Record<AppTheme["size"], number> = { small: 0.93, normal: 1, large: 1.12 };
/** Tailwind's own text sizes, in rem. */
const TEXT = { xs: 0.75, sm: 0.875, base: 1, lg: 1.125, xl: 1.25, "2xl": 1.5, "3xl": 1.875 };

const rem = (value: number) => `${Number(value.toFixed(4))}rem`;

function shadowOf(depth: AppTheme["depth"], dark: boolean): string {
  if (depth === "flat") return "none";
  const strength = dark ? 0.5 : depth === "soft" ? 0.09 : 0.14;
  const ink = `rgb(0 0 0 / ${strength})`;
  return depth === "soft" ? `0 1px 3px ${ink}` : `0 2px 4px ${ink}, 0 8px 20px ${ink}`;
}

/**
 * Every variable a theme sets, for one of the two modes.
 *
 * Always the whole set. A small live piece of one theme is shown inside an app
 * that wears another, and whatever it left out it would take from that one.
 */
export function themeVariables(
  theme: AppTheme,
  main: string,
  dark: boolean,
): Record<string, string> {
  const grounds: Grounds = dark
    ? {
        // A dark page with a little of the app's own colour in it.
        page: mix("#0d1118", main, 0.06),
        panel: mix("#1a212d", main, 0.08),
        text: mix("#f1f5f9", main, 0.04),
        dark,
      }
    : {
        page: theme.page,
        panel: theme.panel,
        text: readable(theme.text, [theme.page, theme.panel], "#000000", 7),
        dark,
      };
  const { page, panel, text } = grounds;
  const grey = greys(grounds);
  // A black button would be lost on a dark page.
  const filled = (color: string) => (dark ? readable(color, [page, panel], "#ffffff", 3) : color);
  const [button, chip] = [filled(main), filled(theme.accent)];
  const over = (color: string) =>
    mix(color, inkOn(color) === "#ffffff" ? "#000000" : "#ffffff", 0.14);
  const mains = shadesOf(main, grounds);
  const accents = shadesOf(theme.accent, grounds);

  const drawn = theme.borderColor
    ? mix(panel, theme.borderColor, dark ? 0.5 : theme.border === "light" ? 0.45 : 1)
    : mix(panel, text, theme.border === "strong" ? 0.5 : 0.15);
  const [small, medium, large] = CORNERS[theme.corners];

  return {
    ...named("gray", grey),
    ...named("blue", mains),
    ...named("indigo", accents),
    "--theme-page": page,
    "--theme-panel": panel,
    "--theme-text": text,
    "--theme-soft": grey[dark ? 300 : 600],
    "--theme-muted": grey[dark ? 400 : 500],
    "--theme-hover": grey[dark ? 700 : 100],
    "--theme-solid": grey[dark ? 600 : 800],
    "--theme-link": mains[600],
    "--theme-accent-link": accents[dark ? 300 : 800],
    "--theme-main": button,
    "--theme-main-over": over(button),
    "--theme-on-main": inkOn(button),
    "--theme-accent": chip,
    "--theme-accent-over": over(chip),
    "--theme-on-accent": inkOn(chip),
    // See-through and not absent: a reader who asks for more contrast gets
    // their borders back (`.contrast`), which needs a border to be there.
    "--theme-line": theme.border === "none" ? "transparent" : drawn,
    // What is typed into or pressed keeps an edge, or nobody would find it.
    "--theme-edge": theme.border === "none" ? mix(panel, text, 0.24) : drawn,
    "--theme-line-width": theme.borderWidth === "thick" ? "2px" : "1px",
    "--theme-corner": rem(small),
    "--radius-sm": rem(small),
    "--radius-md": rem((small + medium) / 2),
    "--radius-lg": rem(medium),
    "--radius-xl": rem(large),
    "--radius-2xl": rem(large),
    "--theme-shadow": shadowOf(theme.depth, dark),
    "--spacing": rem(SPACING[theme.spacing]),
    "--font-sans": FONTS[theme.font].stack,
    "--theme-title-font": FONTS[theme.titleFont].stack,
    "--theme-size": rem(SIZE[theme.size]),
    ...Object.fromEntries(
      Object.entries(TEXT).map(([name, size]) => [`--text-${name}`, rem(size * SIZE[theme.size])]),
    ),
  };
}

const block = (selector: string, variables: Record<string, string>) =>
  `${selector} {\n${Object.entries(variables)
    .map(([name, value]) => `  ${name}: ${value};`)
    .join("\n")}\n}`;

/** The stylesheet an app's pages are given: both modes, since the reader can change theirs. */
export const themeCss = (theme: AppTheme, main: string) =>
  `${block("html.app-theme", themeVariables(theme, main, false))}\n${block(
    "html.app-theme.dark",
    themeVariables(theme, main, true),
  )}`;
