import type { DateMonthStyle, DateOrder } from "@simitless/plugin-sdk/client";
import { useEffect, useState } from "react";

/**
 * B34 — per-user display and accessibility preferences.
 *
 * ## Why these live on the account and the theme does not
 *
 * `theme.ts` keeps light/dark in `localStorage`, per device, and that is right
 * for it: a bright office and a dark bedroom are genuinely different places to
 * want different things, and the choice is a taste.
 *
 * Contrast and text size are not tastes. They are what somebody needs in order
 * to read the screen, and that need does not change when they pick up a
 * different laptop. So they follow the **account**, the way B35's zone does.
 * The date format is a third case — a locale habit — and also belongs to the
 * person rather than the machine.
 *
 * ## The mirror, and the flash it prevents
 *
 * Account preferences arrive from a fetch, which is one or two frames after
 * first paint. For most settings a brief wrong value is invisible; for these
 * it is the whole problem — a flash of small, low-contrast text aimed at
 * precisely the people who set the preference because they cannot read that.
 *
 * So every applied value is mirrored into `localStorage` and re-applied
 * synchronously on the next load, before React mounts. The account stays the
 * source of truth and overwrites the mirror as soon as it lands; the mirror
 * only decides what the first frame looks like.
 */

export type ContrastPreference = "auto" | "more";
export type TextSizePreference = "auto" | "large" | "larger";

export interface DisplayPrefs {
  zone?: string;
  dateOrder?: DateOrder;
  dateMonth?: DateMonthStyle;
  contrast?: ContrastPreference;
  textSize?: TextSizePreference;
}

const STORAGE_KEY = "simitless.displayPrefs";

/** The mirror. Never the source of truth — see the docblock. */
export function cachedPrefs(): DisplayPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as DisplayPrefs) : {};
  } catch {
    // A corrupt mirror must not stop the app booting; the account will refill
    // it within a frame or two anyway.
    return {};
  }
}

/**
 * Put the preferences on `<html>`.
 *
 * "auto" means *follow the device*, so contrast defers to `prefers-contrast`
 * exactly as the theme defers to `prefers-color-scheme`. Someone who has
 * already told their operating system what they need should not have to say it
 * again here.
 */
export function applyDisplayPrefs(prefs: DisplayPrefs): void {
  const root = document.documentElement;

  const wantsContrast =
    prefs.contrast === "more" ||
    ((prefs.contrast ?? "auto") === "auto" &&
      window.matchMedia("(prefers-contrast: more)").matches);
  root.classList.toggle("contrast", wantsContrast);

  root.classList.toggle("text-large", prefs.textSize === "large");
  root.classList.toggle("text-larger", prefs.textSize === "larger");
}

/** Apply the mirror before React mounts, so the first frame is already right. */
export function applyCachedDisplayPrefs(): void {
  applyDisplayPrefs(cachedPrefs());
}

/**
 * Track the account's preferences, apply them, and keep the mirror fresh.
 *
 * `prefs` is whatever the account query returned — `undefined` while it is in
 * flight, at which point the mirror is already on screen and nothing should
 * change.
 */
export function useAppliedDisplayPrefs(prefs: DisplayPrefs | undefined): DisplayPrefs {
  const [applied, setApplied] = useState<DisplayPrefs>(cachedPrefs);

  useEffect(() => {
    if (!prefs) return;
    setApplied(prefs);
    applyDisplayPrefs(prefs);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Private browsing, quota, a disabled store: the preference still
      // applies for this session, it just cannot pre-empt the next one.
    }
  }, [prefs]);

  // Follow the system while the reader has not overridden it, the same way
  // `useTheme` follows `prefers-color-scheme`.
  useEffect(() => {
    const contrastAuto = !applied.contrast || applied.contrast === "auto";
    if (!contrastAuto) return;
    const media = window.matchMedia("(prefers-contrast: more)");
    const onChange = () => applyDisplayPrefs(applied);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [applied]);

  return applied;
}

/**
 * What gets sent back. `null` on a key means *clear it*.
 *
 * The server merges an update into what it already holds rather than replacing
 * it — so B34 adding a key cannot wipe B35's zone. The cost of that merge is
 * that leaving a key out is not the same as unsetting it: dropping `dateOrder`
 * from the payload keeps whatever was stored. Returning to "auto" therefore has
 * to be said out loud, which is what the null is for.
 */
export type DisplayPrefsUpdate = { [K in keyof DisplayPrefs]?: DisplayPrefs[K] | null };

/** Merge one change into the current set, for a control that edits one key. */
export function withPref<K extends keyof DisplayPrefs>(
  prefs: DisplayPrefs,
  key: K,
  value: DisplayPrefs[K],
): DisplayPrefsUpdate {
  // "auto" is the absence of a preference, so it is sent as an explicit null
  // rather than an omission — see `DisplayPrefsUpdate`.
  return { ...prefs, [key]: value === undefined || value === "auto" ? null : value };
}

/** The date-format half, in the shape the SDK's formatter takes. */
export function dateFormatOf(prefs: DisplayPrefs): {
  order?: DateOrder;
  month?: DateMonthStyle;
} {
  return { order: prefs.dateOrder, month: prefs.dateMonth };
}
