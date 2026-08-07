-- B32 perf archive: what real browsers measured loading real pages
-- (legacy `recordPageTimeStats`, which hung these on the session document).
--
-- The columns are PerformanceNavigationTiming plus what navigator.connection
-- offers. Every metric is nullable: a browser that does not expose one must be
-- able to report the rest rather than being dropped whole, and a zero would
-- read as "instant" instead of "unknown".
--
-- What is deliberately NOT here is the interesting part. Legacy stored these
-- against the session, alongside the IP, the user agent and the last URL, which
-- turned every page load into a behavioural record of one person's browsing.
-- Percentiles need none of that. `route` is the matched pattern rather than the
-- URL — `/w/:workspaceId/a/:appId`, never the ids — so a timing cannot be
-- traced back to which workspace, app or record somebody opened. `user_id`
-- survives only to split signed-in from anonymous traffic, is nullable, and is
-- cleared rather than cascaded when the account goes: the reading stays valid
-- history, it just stops being attributable.
CREATE TABLE IF NOT EXISTS page_timings (
  id text PRIMARY KEY,
  route text NOT NULL,
  user_id text REFERENCES users(id) ON DELETE SET NULL,
  release text,
  ttfb_ms integer,
  dns_ms integer,
  response_ms integer,
  dom_complete_ms integer,
  load_complete_ms integer,
  effective_type text,
  downlink_mbps double precision,
  rtt_ms integer,
  at timestamptz NOT NULL DEFAULT now()
);

-- Every read is "the last N days", optionally narrowed to one route, and the
-- retention sweep deletes by age. One index serves all three.
CREATE INDEX IF NOT EXISTS page_timings_at_idx ON page_timings (at DESC);
CREATE INDEX IF NOT EXISTS page_timings_route_at_idx ON page_timings (route, at DESC);
