import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { CaptureProvider } from "./capture/context";
import { applyCachedDisplayPrefs } from "./displayPrefs";
import { I18nProvider } from "./i18n";
import { loadMapTiles } from "./mapTiles";
import { reportPageTiming } from "./pageTiming";
import { registerServiceWorker } from "./registerServiceWorker";
import { router } from "./router";
import "./styles.css";

registerServiceWorker();

/** B32 — report what this browser measured loading this page. Fails silently. */
reportPageTiming();

/**
 * B34 — put the reader's contrast and text size on <html> BEFORE React mounts.
 *
 * The account is the source of truth, but it arrives from a fetch a frame or
 * two later. For most settings a brief wrong value is invisible; for these it
 * is the entire problem, since the people who set them are the people who
 * cannot read the default. The mirror decides the first frame; the account
 * corrects it if they ever disagree.
 */
applyCachedDisplayPrefs();

/**
 * B73 — where this deployment's maps draw from, asked for before anything can
 * need it. A map renders no tiles until the answer arrives, so starting the
 * request here is what keeps that moment short.
 */
loadMapTiles();

const queryClient = new QueryClient();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <I18nProvider>
      <QueryClientProvider client={queryClient}>
        {/* B77 — one capture queue for the whole app. Inside the query client
            because a drain makes ordinary API calls, and above the router so
            reconnecting drains wherever somebody has navigated to. */}
        <CaptureProvider>
          <RouterProvider router={router} />
        </CaptureProvider>
      </QueryClientProvider>
    </I18nProvider>
  </StrictMode>,
);
