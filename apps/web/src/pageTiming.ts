/**
 * B32 — report what this browser measured loading this page (legacy
 * `recordPageTimeStats`).
 *
 * Real-user monitoring: a synthetic check from a datacentre tells you the
 * server is fine, which is not the question anybody is asking when they say the
 * app feels slow. This reports what actually happened on somebody's laptop, on
 * their connection.
 *
 * Everything here fails silently. A page must never break, warn, or block
 * because a metrics beacon could not be sent — the reading is worth having and
 * worth nothing.
 */

import { toInternalPath } from "./addresses";

/** Not in lib.dom: `navigator.connection` is still an unshipped draft API. */
interface NetworkInformation {
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
}

/**
 * The browser reports sub-millisecond floats; the archive stores integers.
 * Used for values where 0 is a real reading — `navigator.connection.rtt` is
 * rounded to 25 ms steps and genuinely reports 0 on a local connection.
 */
function ms(value: number | undefined): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return undefined;
  return Math.round(value);
}

/**
 * A navigation-timing mark, where **0 means the phase has not been reached**
 * rather than "it took no time". Every mark is 0 before the event that sets it,
 * so treating one as a measurement is how a beacon sent mid-load reports a 0 ms
 * page — a number that then sits in the archive dragging every percentile down.
 * No navigation phase legitimately takes zero milliseconds.
 */
function mark(value: number | undefined): number | undefined {
  return value ? ms(value) : undefined;
}

/**
 * A duration between two marks, or undefined when either is missing. A cached
 * response never touches DNS, so both of its marks are 0 and the phase is
 * absent rather than instant.
 */
function span(end: number | undefined, start: number | undefined): number | undefined {
  if (!end || !start || end < start) return undefined;
  return ms(end - start);
}

export interface PageTimingBeacon {
  path: string;
  ttfbMs?: number;
  dnsMs?: number;
  responseMs?: number;
  domCompleteMs?: number;
  loadCompleteMs?: number;
  effectiveType?: string;
  downlinkMbps?: number;
  rttMs?: number;
}

/**
 * Build the beacon from a navigation entry. Exported for tests — the browser
 * APIs it reads cannot be exercised in a unit test, but the arithmetic over
 * them is exactly where an off-by-one phase silently becomes a wrong number.
 */
export function beaconFrom(
  entry: Partial<PerformanceNavigationTiming> | undefined,
  path: string,
  connection?: NetworkInformation,
): PageTimingBeacon | null {
  if (!entry) return null;
  const beacon: PageTimingBeacon = {
    path,
    // Time to first byte, measured from the navigation start rather than from
    // `fetchStart`: what the reader waited, not what the network waited.
    ttfbMs: mark(entry.responseStart),
    dnsMs: span(entry.domainLookupEnd, entry.domainLookupStart),
    responseMs: span(entry.responseEnd, entry.responseStart),
    domCompleteMs: mark(entry.domComplete),
    loadCompleteMs: mark(entry.loadEventEnd),
    effectiveType: connection?.effectiveType,
    downlinkMbps: connection?.downlink,
    rttMs: ms(connection?.rtt),
  };
  // A navigation with nothing measurable is not worth a request.
  const hasAnyMetric = (
    ["ttfbMs", "dnsMs", "responseMs", "domCompleteMs", "loadCompleteMs"] as const
  ).some((key) => beacon[key] !== undefined);
  if (!hasAnyMetric) return null;
  // `undefined` keys would serialize away anyway; dropping them keeps the
  // request body honest about what was actually measured.
  return JSON.parse(JSON.stringify(beacon)) as PageTimingBeacon;
}

/**
 * Send once, after load, when the page is idle. `sendBeacon` because the
 * request must survive the reader navigating away a moment later — a `fetch`
 * from an unloading page is cancelled, which is precisely when a slow page's
 * timing would be lost.
 */
export function reportPageTiming(): void {
  if (typeof window === "undefined" || typeof performance?.getEntriesByType !== "function") return;

  const send = () => {
    try {
      const [entry] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
      const connection = (navigator as Navigator & { connection?: NetworkInformation }).connection;
      // The build id is stamped server-side rather than sent: the client would
      // have to fetch /api/health to know it, and a release string a caller can
      // choose is one more thing an unauthenticated endpoint has to distrust.
      // The internal spelling, so a screen is one route in the report whether
      // it was opened on the platform's host or by its short address on a
      // customer's (B121). The server masks what identifies anything.
      const beacon = beaconFrom(entry, toInternalPath(window.location.pathname), connection);
      if (!beacon) return;
      const body = new Blob([JSON.stringify(beacon)], { type: "application/json" });
      if (typeof navigator.sendBeacon === "function") {
        navigator.sendBeacon("/api/telemetry/page", body);
      } else {
        void fetch("/api/telemetry/page", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(beacon),
          keepalive: true,
        }).catch(() => {});
      }
    } catch {
      // Measurement must never be the thing that breaks the page.
    }
  };

  // `loadEventEnd` is 0 until the load event has finished, so reading it during
  // load would report a zero for the metric this exists to collect.
  if (document.readyState === "complete") setTimeout(send, 0);
  else window.addEventListener("load", () => setTimeout(send, 0), { once: true });
}
