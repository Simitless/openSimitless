// PWA/offline shell (ROADMAP.md backlog #10): installable app + an offline
// read cache for the app shell. Deliberately NOT a full Workbox/vite-plugin-pwa
// setup — there's no build-time asset manifest to precache against, so this
// caches the shell opportunistically as it's actually requested, and never
// touches `/api/*` at all.
//
// Why API responses are out of scope here (not an oversight): the web
// client authenticates via a session COOKIE, not a token in the URL or a
// header (see apps/web/src/api.ts's request() — no Authorization header is
// ever set). The Cache Storage API keys purely by request URL; it cannot
// see which cookie/session produced a cached response. On a shared device
// with guest/anonymous accounts (an expected flow here, not an edge case),
// caching `GET /api/...` would risk serving one signed-in-then-out user's
// workspace data to whoever signs in next. Caching only the static shell
// (HTML/JS/CSS/icons — the same for every visitor) sidesteps that risk
// entirely. Per-workspace offline data is a real follow-up, not this PR.

const CACHE = "shell-v1";
const OFFLINE_URL = "/";

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add(OFFLINE_URL)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

/** Vite fingerprints these by content hash — safe to cache indefinitely. */
function isImmutableAsset(url) {
  return url.pathname.startsWith("/assets/");
}

function isShellFile(url) {
  return (
    url.pathname === "/manifest.webmanifest" ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/favicon.ico"
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Never intercept the API, the WebSocket upgrade, or file downloads — see
  // the module comment above for why.
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/files/") ||
    url.pathname === "/ws"
  )
    return;

  if (request.mode === "navigate") {
    // Network-first: a stale cached shell would otherwise mask a real deploy.
    // Falling back to the cached shell is what lets the installed app open
    // at all when there's no network.
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          void caches.open(CACHE).then((cache) => cache.put(OFFLINE_URL, copy));
          return response;
        })
        .catch(() => caches.match(OFFLINE_URL)),
    );
    return;
  }

  // The manifest and icons keep their names when their content changes — a
  // pro build replaces the open icons under the same paths, and a self-hoster
  // swaps in their own — so cache-first would show a visitor the first icon
  // their worker ever saw, for good. That is what kept simitless.com's tabs on
  // the open placeholder after its own favicon shipped. Serve the cached copy
  // (it is what makes the installed app open offline) and refresh it behind
  // the response, so the next load has the current one.
  if (isShellFile(url)) {
    event.respondWith(
      caches.open(CACHE).then((cache) =>
        cache.match(request).then((cached) => {
          const refreshed = fetch(request)
            .then((response) => {
              if (response.ok) void cache.put(request, response.clone());
              return response;
            })
            .catch(() => cached);
          if (cached) {
            event.waitUntil(refreshed);
            return cached;
          }
          return refreshed;
        }),
      ),
    );
    return;
  }

  if (isImmutableAsset(url)) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ??
          fetch(request).then((response) => {
            const copy = response.clone();
            void caches.open(CACHE).then((cache) => cache.put(request, copy));
            return response;
          }),
      ),
    );
  }
});
