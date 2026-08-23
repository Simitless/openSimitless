/**
 * PWA/offline shell (DECISIONS.md backlog #10). Registered only in a
 * production build: Vite's dev server serves unbundled modules on every
 * request, which a caching service worker would fight (stale modules,
 * confusing HMR) for no offline benefit dev never needs anyway.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD) return;
  if (!("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js");
  });
}

/**
 * Purge the shell cache on sign-out. Nothing sensitive is cached there
 * today (see sw.js's module comment — `/api/*` is never intercepted), but a
 * service worker persists across sessions on a shared device, so this is
 * cheap, correct hygiene rather than load-bearing for the current cache
 * contents: a future cache that DOES hold per-user data inherits this for
 * free instead of needing its own sign-out wiring.
 */
export async function clearServiceWorkerCaches(): Promise<void> {
  if (!("caches" in window)) return;
  const keys = await caches.keys();
  await Promise.all(keys.map((key) => caches.delete(key)));
}
