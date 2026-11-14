import { useCallback, useSyncExternalStore } from "react";

/**
 * Using an app and building it are two different things to be doing, and the
 * screen says which.
 *
 * **Use** is the default, for everybody: the tables, the pages, the
 * dashboards — what the app is *for*. **Build** adds what changes it: new data
 * types, the schema, settings, workflows, documents, email, export. It is one
 * button away ("Edit app") for the people allowed to build and does not exist
 * for anybody else (access.ts).
 *
 * Before this the two were one screen. Somebody entering a record sat beside
 * a "New data type name" box and a Schema button; the person who built the app
 * could not see it as the people using it do.
 *
 * ## An empty app opens in build
 *
 * With no tables there is nothing to use, so the only thing a builder could
 * do with "use" is leave it. That is the one exception, and it is not stored:
 * add a table and the app opens in use like any other.
 *
 * ## Remembered per app, in this browser
 *
 * Somebody building is building for a while — across tables, reloads and a
 * lunch break — and being dropped back into use on every navigation would
 * make "Edit app" a button pressed fifty times a day. Per app, because
 * building one says nothing about the next one opened. Local storage rather
 * than the account: it is a state of work on this screen, not a preference.
 *
 * ## `DEFAULT_KEY`
 *
 * A browser can say "open every app in build". Nothing in the product sets
 * it. The end-to-end suite does (tests/e2e/specs/fixtures.ts): five hundred
 * specs drive the product as its builder, and the alternative to one line
 * there was a click added to each. It grants nothing — the switch only shows
 * controls, to somebody who may use them.
 */

const APP_PREFIX = "simitless.build.";
export const DEFAULT_KEY = "simitless.buildDefault";

const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Another tab on the same app: keep them saying the same thing.
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null; // private mode — the switch still works for the page's life
  }
}

/** For when storage refuses: the choice lives here until the tab closes. */
const inMemory = new Map<string, string>();

function stored(appId: string): string | null {
  return read(APP_PREFIX + appId) ?? inMemory.get(appId) ?? null;
}

/**
 * Which mode an app opens in. Pure, so the rule can be tested as a rule.
 *
 * `choice` is what was last chosen for this app in this browser, if anything.
 */
export function modeFor(input: {
  canBuild: boolean;
  /** No tables yet. Undefined while the type tree is still loading. */
  empty: boolean | undefined;
  choice: string | null;
  browserDefault: string | null;
}): "use" | "build" {
  if (!input.canBuild) return "use";
  if (input.choice === "on") return "build";
  if (input.choice === "off") return "use";
  if (input.browserDefault === "on") return "build";
  return input.empty === true ? "build" : "use";
}

/**
 * Whether this app is being built right now, and the switch.
 *
 * `building` is always false for somebody who cannot build, whatever is
 * stored — a role can be taken away while a browser still remembers.
 */
export function useBuildMode(
  appId: string | undefined,
  input: { canBuild: boolean; empty: boolean | undefined },
): { building: boolean; setBuilding: (on: boolean) => void } {
  const snapshot = useSyncExternalStore(
    subscribe,
    () => `${appId ? stored(appId) : null}|${read(DEFAULT_KEY)}`,
    () => "null|null",
  );
  const [choice, browserDefault] = snapshot
    .split("|")
    .map((part) => (part === "null" ? null : part));
  const building =
    modeFor({
      canBuild: input.canBuild,
      empty: input.empty,
      choice: choice ?? null,
      browserDefault: browserDefault ?? null,
    }) === "build";

  const setBuilding = useCallback(
    (on: boolean) => {
      if (!appId) return;
      const value = on ? "on" : "off";
      inMemory.set(appId, value);
      try {
        window.localStorage.setItem(APP_PREFIX + appId, value);
      } catch {
        // kept in memory above
      }
      for (const listener of listeners) listener();
    },
    [appId],
  );

  return { building, setBuilding };
}
