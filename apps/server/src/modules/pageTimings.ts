/**
 * B32 — the perf archive (legacy `recordPageTimeStats`).
 *
 * Two jobs live here: reducing a submitted path to a route *pattern* before it
 * is stored, and reducing stored rows to percentiles when they are read.
 *
 * Legacy did neither. It stored the last URL verbatim on the session document
 * and rendered the raw rows in a table. The URL made every timing a record of
 * which workspace and which record somebody opened; the raw table answered no
 * question an operator actually has ("is it slow?" is a percentile question,
 * and a mean hides exactly the tail that makes people complain).
 */

/** Metrics a report can rank by. All milliseconds. */
export const TIMING_METRICS = [
  "ttfbMs",
  "dnsMs",
  "responseMs",
  "domCompleteMs",
  "loadCompleteMs",
] as const;

export type TimingMetric = (typeof TIMING_METRICS)[number];

/**
 * A path segment that identifies *something* rather than naming a screen.
 * Typed ids are the common case (`app_01h4…`); share tokens and raw UUIDs turn
 * up on public routes and are just as identifying.
 */
const TYPED_ID = /^[a-z]{2,4}_[0-9a-hjkmnp-tv-z]{20,}$/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Opaque secrets (share tokens, create links): long, no vowel structure. */
const OPAQUE = /^[A-Za-z0-9_-]{16,}$/;

/**
 * Route words whose next segment names a thing: `/w/acme/a/crm/t/projects`.
 *
 * Those segments used to be typed ids, which the patterns above catch on
 * sight. They are names now (apps/web/src/addresses.ts) — a customer's
 * workspace, their app, their table — and a short lowercase name looks exactly
 * like a route word. So these are masked by *position*, whatever they contain.
 */
const NAMES_WHAT_FOLLOWS = new Set(["w", "a", "t", "e", "dashboards", "pages"]);

/**
 * Reduce a path to the pattern the archive stores. Anything that identifies a
 * thing becomes `:id`, so a timing says *which screen* was slow and never
 * *whose data* was on it.
 *
 * Unrecognised leading segments are kept — that is how a report distinguishes
 * `/account` from `/admin` — but the rule is "keep what is a known word",
 * inverted from "drop what looks like an id", because a new id format nobody
 * updated this regex for would otherwise be stored verbatim. Segments past a
 * small depth are dropped entirely for the same reason.
 */
export function routePattern(rawPath: string): string {
  const path = rawPath.split("?")[0]?.split("#")[0] ?? "/";
  const segments = path.split("/").filter(Boolean).slice(0, 8);
  if (segments.length === 0) return "/";
  const masked = segments.map((segment, index) => {
    if (index > 0 && NAMES_WHAT_FOLLOWS.has(segments[index - 1]!.toLowerCase())) return ":id";
    if (TYPED_ID.test(segment) || UUID.test(segment) || OPAQUE.test(segment)) return ":id";
    // Anything with a digit run is likely a key of some kind; and anything long
    // enough to be a slug of somebody's data is not a route name.
    if (/\d{3,}/.test(segment) || segment.length > 24) return ":id";
    return segment.toLowerCase();
  });
  return `/${masked.join("/")}`;
}

/**
 * Nearest-rank percentile over a sorted-ascending array. Nearest-rank rather
 * than interpolating: an interpolated p95 is a number nobody's browser
 * measured, and for a "how slow does it get" reading a real observation is the
 * honest answer.
 */
export function percentile(sortedAscending: number[], fraction: number): number | null {
  if (sortedAscending.length === 0) return null;
  const rank = Math.ceil(fraction * sortedAscending.length);
  const index = Math.min(Math.max(rank, 1), sortedAscending.length) - 1;
  return sortedAscending[index] ?? null;
}

export interface MetricSummary {
  p50: number | null;
  p75: number | null;
  p95: number | null;
  count: number;
}

export function summarize(values: (number | null)[]): MetricSummary {
  // A browser that did not report a metric contributes nothing to it, rather
  // than contributing a zero that would drag every percentile down.
  const present = values
    .filter((value): value is number => typeof value === "number")
    .sort((a, b) => a - b);
  return {
    p50: percentile(present, 0.5),
    p75: percentile(present, 0.75),
    p95: percentile(present, 0.95),
    count: present.length,
  };
}

export interface TimingRow {
  route: string;
  userId: string | null;
  ttfbMs: number | null;
  dnsMs: number | null;
  responseMs: number | null;
  domCompleteMs: number | null;
  loadCompleteMs: number | null;
}

export interface RouteReport {
  route: string;
  samples: number;
  metrics: Record<TimingMetric, MetricSummary>;
}

/**
 * Percentiles per route, slowest first by p95 of the metric asked for — the
 * order that puts the page people are complaining about at the top.
 */
export function reportByRoute(rows: TimingRow[], rankBy: TimingMetric = "loadCompleteMs") {
  const byRoute = new Map<string, TimingRow[]>();
  for (const row of rows) {
    const bucket = byRoute.get(row.route);
    if (bucket) bucket.push(row);
    else byRoute.set(row.route, [row]);
  }

  const routes: RouteReport[] = [...byRoute].map(([route, group]) => ({
    route,
    samples: group.length,
    metrics: Object.fromEntries(
      TIMING_METRICS.map((metric) => [metric, summarize(group.map((row) => row[metric]))]),
    ) as Record<TimingMetric, MetricSummary>,
  }));

  // A route nobody measured sorts last rather than first: `null` is "unknown",
  // and unknown is not slower than every measured route.
  routes.sort((a, b) => (b.metrics[rankBy].p95 ?? -1) - (a.metrics[rankBy].p95 ?? -1));
  return routes;
}
