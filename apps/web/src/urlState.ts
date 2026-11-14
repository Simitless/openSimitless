import { useCallback, useSyncExternalStore } from "react";

/**
 * M43 follow-up 2 — a piece of screen state that lives in the address bar.
 *
 * Legacy drove its edit panels from the URL (`?edit=schema`), which is what
 * made them shareable, bookmarkable, and closeable with the Back button.
 * Holding the same state in `useState` loses all three: the drawer somebody is
 * looking at cannot be sent to a colleague, survives no reload, and swallows
 * Back — or rather does not, since Back leaves the app entirely while a panel
 * is open, which is the worst of the three.
 *
 * (The selected table was the other user of this, as `?table=`. It is part of
 * the path since B79 — see `addresses.ts` — which leaves the panels.)
 *
 * Deliberately plain `URLSearchParams` and `history`, not the router's typed
 * search params: `?ppv=` (B17's shareable perspective link) already works this
 * way, and one mechanism for "state in the query string" is better than two —
 * particularly as these two appear on the same screen and must not fight over
 * the URL.
 *
 * ## The query string is shared state, so it needs subscribers
 *
 * Two components on one screen read `?edit=`: the page that renders the drawer,
 * and the breadcrumb menu that opens it. `pushState` does **not** fire
 * `popstate` — that event is for the *user* navigating — so a hook that only
 * listened for it would never see a write made by the other component, and the
 * menu would change the URL while the drawer stayed shut. That was not
 * hypothetical; it is how the first version of this failed.
 *
 * Hence one store: every write notifies every reader, and `popstate` feeds the
 * same channel so Back and Forward are indistinguishable from a write.
 */

const listeners = new Set<() => void>();

function announce(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("popstate", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("popstate", listener);
  };
}

/**
 * A named query parameter, and a setter for it.
 *
 * **Push, not replace**, for panels: opening one adds a history entry, so Back
 * closes it and lands the reader where they were, and closing walks back over
 * the entry rather than pushing a "closed" state that would have to be walked
 * over twice. Pass `push: false` for view state — which table is selected, say
 * — where Back should return to the previous *screen* rather than stepping
 * through everything somebody clicked on the way here. That is the same
 * distinction `?ppv=` already makes by replacing.
 */
export function useUrlParam(
  name: string,
  options: { push?: boolean } = {},
): [string | null, (value: string | null) => void] {
  const push = options.push ?? true;
  // The snapshot is the whole query string rather than the parsed value: it is
  // a stable primitive React can compare, and it changes exactly when any
  // parameter does.
  const search = useSyncExternalStore(
    subscribe,
    () => window.location.search,
    () => "",
  );
  const value = new URLSearchParams(search).get(name);

  const set = useCallback(
    (next: string | null) => {
      const url = new URL(window.location.href);
      const current = url.searchParams.get(name);
      if (current === next) return;
      if (next === null) url.searchParams.delete(name);
      else url.searchParams.set(name, next);

      if (!push) {
        window.history.replaceState(window.history.state, "", url);
      } else if (
        next === null &&
        current !== null &&
        window.history.state?.simitlessPanel === name
      ) {
        // Closing what we opened: consume the entry instead of adding another.
        // `back()` fires popstate, which announces through the same channel.
        window.history.back();
        return;
      } else {
        window.history.pushState({ simitlessPanel: next === null ? null : name }, "", url);
      }
      announce();
    },
    [name, push],
  );

  return [value, set];
}

/**
 * The same, narrowed to a known set.
 *
 * A query string is somebody else's text — a stale bookmark, a truncated paste,
 * a guess — so a value outside the set reads as absent rather than opening
 * something unexpected or rendering nothing at all.
 */
export function useUrlEnum<T extends string>(
  name: string,
  allowed: readonly T[],
  options: { push?: boolean } = {},
): [T | null, (value: T | null) => void] {
  const [raw, set] = useUrlParam(name, options);
  const value = (allowed as readonly string[]).includes(raw ?? "") ? (raw as T) : null;
  return [value, set];
}
