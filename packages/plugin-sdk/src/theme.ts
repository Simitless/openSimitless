import { z } from "zod";

/**
 * B180 — what an app looks like, as choices and not as CSS.
 *
 * Values can be checked, they follow the app into an export, a template or a
 * copy, and they cannot carry anything but a theme. What they come to on the
 * screen is worked out where they are drawn (`apps/web/src/appTheme.ts`).
 *
 * Here because both sides read it: the server to refuse what is not a theme,
 * the browser to offer the choices and to draw them.
 *
 * The main colour is not among them. It is the app's `brandColor`, which was
 * there first and which a portal's sign-in card reads too: kept twice, the two
 * would one day differ.
 */

const hex = z.string().regex(/^#[0-9a-f]{6}$/i, "must be a colour such as #2563eb");

/** How bright a colour is to the eye, from 0 to 1 (WCAG 2). */
export function luminanceOf(color: string): number {
  const channel = (at: number) => {
    const value = Number.parseInt(color.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** How well one colour reads on another, from 1 to 21 (WCAG 2). */
export function contrastBetween(a: string, b: string): number {
  const [dark, light] = [luminanceOf(a), luminanceOf(b)].sort((x, y) => x - y) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/**
 * A background has to be light: the reader chooses between light and dark, and
 * the dark one is worked out from the theme. A dark background here would give
 * them the same answer twice.
 */
export const isLightEnough = (color: string) => luminanceOf(color) >= 0.6;
const background = hex.refine(isLightEnough, {
  message: "must be a light colour; the dark mode is worked out from it",
});

/** Served by the instance, never by a font service, which would learn who opens the app. */
export const THEME_FONTS = [
  "system",
  "serif",
  "mono",
  "inter",
  "nunito",
  "grotesk",
  "atkinson",
  "source-serif",
  "lora",
] as const;

export const THEME_CHOICES = {
  border: ["none", "light", "strong"],
  borderWidth: ["thin", "thick"],
  corners: ["square", "slight", "normal", "round"],
  depth: ["flat", "soft", "deep"],
  spacing: ["compact", "normal", "roomy"],
  size: ["small", "normal", "large"],
} as const;

export const themeSchema = z.object({
  accent: hex.default("#4f46e5"),
  page: background.default("#ffffff"),
  panel: background.default("#ffffff"),
  text: hex.default("#111827"),
  border: z.enum(THEME_CHOICES.border).default("light"),
  /** Left out, it is worked out from the panel and the text. */
  borderColor: hex.nullable().default(null),
  borderWidth: z.enum(THEME_CHOICES.borderWidth).default("thin"),
  corners: z.enum(THEME_CHOICES.corners).default("normal"),
  depth: z.enum(THEME_CHOICES.depth).default("flat"),
  spacing: z.enum(THEME_CHOICES.spacing).default("normal"),
  font: z.enum(THEME_FONTS).default("system"),
  titleFont: z.enum(THEME_FONTS).default("system"),
  size: z.enum(THEME_CHOICES.size).default("normal"),
});

export type AppTheme = z.infer<typeof themeSchema>;
export type ThemeFont = AppTheme["font"];

/** What an app wears with neither a theme nor a colour of its own. */
export const DEFAULT_MAIN = "#2563eb";

/** The theme in an app's settings, or null when there is none, or none that can be read. */
export function themeOf(config: unknown): AppTheme | null {
  const theme = (config as { theme?: unknown } | null | undefined)?.theme;
  if (!theme) return null;
  const parsed = themeSchema.safeParse(theme);
  return parsed.success ? parsed.data : null;
}

/** The app's main colour, where it is one a theme can be worked out from. */
export function mainOf(config: unknown): string {
  const color = (config as { brandColor?: unknown } | null | undefined)?.brandColor;
  return hex.safeParse(color).success ? (color as string) : DEFAULT_MAIN;
}

/** What of an app's settings a visitor's browser needs to draw it, and nothing else of them. */
export interface AppLook {
  brandColor: string | null;
  theme: AppTheme | null;
}

export function lookOf(config: unknown): AppLook {
  const color = (config as { brandColor?: unknown } | null | undefined)?.brandColor;
  return { brandColor: typeof color === "string" ? color : null, theme: themeOf(config) };
}

export interface ReadyTheme {
  /** A name of its own, like a font's, so it is the same in every language. */
  name: string;
  main: string;
  theme: AppTheme;
}

const ready = (name: string, main: string, theme: z.input<typeof themeSchema>): ReadyTheme => ({
  name,
  main,
  theme: themeSchema.parse(theme),
});

/** The ready-made ones. Choosing one copies it: changing this list changes no app. */
export const READY_THEMES: readonly ReadyTheme[] = [
  ready("Porcelain", "#2563eb", {
    accent: "#4f46e5",
    page: "#f6f8fb",
    text: "#0f172a",
    depth: "soft",
    font: "inter",
    titleFont: "inter",
  }),
  ready("Ink", "#18181b", {
    accent: "#52525b",
    text: "#09090b",
    border: "strong",
    corners: "square",
  }),
  ready("Fjord", "#0f5e8c", {
    accent: "#0d9488",
    page: "#eaf1f6",
    panel: "#fbfdfe",
    text: "#102a3a",
    corners: "slight",
    font: "inter",
    titleFont: "grotesk",
  }),
  ready("Forest", "#166534", {
    accent: "#a16207",
    page: "#f1f5ee",
    panel: "#fdfefb",
    text: "#16261b",
    font: "nunito",
    titleFont: "nunito",
  }),
  ready("Terracotta", "#b4532a", {
    accent: "#3f7566",
    page: "#f8f0e8",
    panel: "#fffcf8",
    text: "#33211a",
    titleFont: "lora",
  }),
  ready("Plum", "#7e22ce", {
    accent: "#be185d",
    page: "#f7f2fb",
    text: "#2a1638",
    border: "none",
    corners: "round",
    depth: "soft",
    font: "nunito",
    titleFont: "nunito",
  }),
  ready("Coral", "#e11d48", {
    accent: "#c2570c",
    page: "#fff4f2",
    text: "#3b1219",
    border: "none",
    corners: "round",
    depth: "deep",
    spacing: "roomy",
    font: "nunito",
    titleFont: "nunito",
  }),
  ready("Canary", "#facc15", {
    accent: "#1d4ed8",
    page: "#fffbea",
    text: "#1c1917",
    border: "strong",
    borderColor: "#1c1917",
    borderWidth: "thick",
    titleFont: "grotesk",
  }),
  ready("Ledger", "#1e3a5f", {
    accent: "#92600a",
    page: "#fbfaf6",
    text: "#1f2328",
    corners: "square",
    spacing: "compact",
    size: "small",
    titleFont: "source-serif",
  }),
  ready("Lagoon", "#0e7490", {
    accent: "#6d28d9",
    page: "#e9f7f7",
    text: "#0c2b33",
    border: "none",
    corners: "round",
    depth: "soft",
    titleFont: "grotesk",
  }),
  ready("Workshop", "#c2410c", {
    accent: "#3f6212",
    page: "#ececea",
    panel: "#f8f8f6",
    text: "#1a1a18",
    border: "strong",
    corners: "slight",
    spacing: "compact",
    font: "mono",
    titleFont: "mono",
    size: "small",
  }),
  ready("Clear", "#1d4ed8", {
    accent: "#9d174d",
    text: "#000000",
    border: "strong",
    spacing: "roomy",
    font: "atkinson",
    titleFont: "atkinson",
    size: "large",
  }),
];
