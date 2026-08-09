-- Bytes a workspace sent to the outside world, per day.
--
-- 0037 counted what a workspace *stores*. On an S3-compatible store that is
-- usually the smaller half of the bill: egress is billed per gigabyte served
-- and storage per gigabyte-month, and a workspace collaborating on video —
-- which is exactly what direct upload was built for — can be cheap to keep and
-- expensive to serve. Nothing counted it at all, so the first sign of it would
-- have been an invoice.
--
-- ## Per day, not a running total
--
-- Storage is a level; bandwidth is a flow. "How many bytes has this workspace
-- ever sent" answers no question anybody asks, while "how much this month,
-- versus last" is the whole point — for an invoice line, for spotting the app
-- that got linked from somewhere large, and for noticing a scraper. A row per
-- workspace per day is small (a thousand workspaces is a thousand rows a day),
-- sums cheaply over any window, and can be pruned by age, which a running
-- counter cannot.
--
-- The day is UTC text like `platform_stats.day`, deliberately: a bandwidth
-- figure is compared against a hosting bill, and hosting bills are not in the
-- reader's local time zone.
--
-- ## What the number is, and is not
--
-- On the **local driver** it is measured: the bytes leave through this process
-- and the response's own `Content-Length` is what gets counted.
--
-- On **S3** the bytes never touch this server — that is the point of the
-- presign redirect — so what is counted is the size of the object whose
-- download we authorised. That over-counts a browser that cancels, a 304, and
-- a range request, and it is the only figure obtainable without a round trip
-- per image. Where the size is not known at redirect time the response is
-- recorded in `unmeasured` rather than guessed, so the credibility of the total
-- is always readable beside it. The store's own access logs remain the
-- authority for what is actually billed.
--
-- ## No ceiling, on purpose
--
-- There is no MAX_EGRESS knob, and that is a decision rather than an omission.
-- A storage cap refuses a new upload — bounded, reversible, and the person can
-- delete something. An egress cap takes a customer's public app off the air
-- mid-month, for visitors who did nothing wrong, with no action available to
-- them. That is the "hard wall at zero" COMMERCIAL.md §3.1 argues against, in
-- its most damaging form. Measure it, show it, bill it if it comes to that.
CREATE TABLE IF NOT EXISTS workspace_bandwidth (
  workspace_id text NOT NULL,
  day text NOT NULL,
  bytes bigint NOT NULL DEFAULT 0,
  responses integer NOT NULL DEFAULT 0,
  -- Responses counted with no byte figure attached. See above.
  unmeasured integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, day)
);

-- The reporting query is "this workspace, this window", which the primary key
-- already serves. This one is for the other direction — "the whole platform,
-- this month", and the retention prune, both of which scan by day.
CREATE INDEX IF NOT EXISTS workspace_bandwidth_day_idx ON workspace_bandwidth (day);
