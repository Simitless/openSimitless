import { useSyncExternalStore } from "react";

/**
 * Whether a CSS media query matches, kept current as the window changes.
 *
 * For the cases a class cannot handle: where the two layouts are different
 * *markup* rather than different styling of the same markup. Rendering both
 * and hiding one with CSS would put every record on the page twice — twice
 * the DOM, and two of everything a screen reader or a test can find.
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    // No window to ask: assume the wide layout, which is the one that holds
    // everything.
    () => true,
  );
}
