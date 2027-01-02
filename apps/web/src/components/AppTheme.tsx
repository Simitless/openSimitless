import { type AppTheme as Theme, mainOf, themeOf } from "@simitless/plugin-sdk/theme";
import { useLayoutEffect, useMemo, useSyncExternalStore } from "react";
import { appColorsCss } from "../appColors";
import { loadFonts, themeCss } from "../appTheme";

/** What an app's settings say of how it looks. */
interface Look {
  brandColor?: string | null;
  theme?: unknown;
}

/**
 * The theme being chosen for an app, which the app wears before anybody has
 * saved it. Beside React and not in it: who chooses is in a drawer, and who
 * wears it is the shell around the page.
 */
let draft: { appId: string; main: string; theme: Theme } | null = null;
const listeners = new Set<() => void>();

export function setThemeDraft(next: typeof draft): void {
  draft = next;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** An app's settings, with the theme being chosen for it in place of its own. */
export function useLook<T extends Look>(appId: string, config: T | null | undefined): T | Look {
  const chosen = useSyncExternalStore(subscribe, () => draft);
  return chosen?.appId === appId
    ? { ...config, brandColor: chosen.main, theme: chosen.theme }
    : (config ?? {});
}

/** Has the whole page wear a theme for as long as this is on it. */
export default function AppTheme({ look }: { look: Look | null | undefined }) {
  // By what it says: the settings are a new object each time they are read.
  const said = JSON.stringify([themeOf(look), mainOf(look)]);
  const [theme, main] = useMemo(() => JSON.parse(said) as [Theme | null, string], [said]);
  const worn = theme !== null;
  useLayoutEffect(() => {
    if (!worn) return;
    document.documentElement.classList.add("app-theme");
    return () => document.documentElement.classList.remove("app-theme");
  }, [worn]);
  useLayoutEffect(() => {
    if (theme) loadFonts([theme]);
  }, [theme]);
  return theme && <style>{themeCss(theme, main)}</style>;
}

/**
 * The app's brand colour on a page: what the three pages that show it need.
 *
 * With a theme the colour is the theme's main one, and the theme colours the
 * page. The palette's variables stay, since an app's own CSS may use them.
 */
export function brandOf(look: Look | null | undefined) {
  const color = look?.brandColor ?? null;
  const themed = themeOf(look) !== null;
  return {
    color,
    className: color ? "app-brand" : "",
    css: color ? appColorsCss(color, !themed) : "",
    title: themed ? { color: "var(--theme-link)" } : color ? { color } : undefined,
  };
}
