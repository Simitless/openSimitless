-- How much of the object store each workspace is using.
--
-- MAX_STORAGE_MB_PER_WORKSPACE existed before this and was enforced by walking
-- the uploads directory on every upload — which is to say it was enforced on
-- local disk only. A deployment on S3 had no quota, no measurement, and no way
-- to answer "who is using the bucket": the bytes were somebody else's problem
-- until the invoice arrived. That is the hole this table fills.
--
-- A stored counter rather than a measurement taken when somebody asks, because
-- the two callers want opposite things. The upload path needs an answer in one
-- indexed read before it accepts bytes; a LIST of the workspace's prefix on
-- every upload is a round trip per page of objects, on the latency path of the
-- feature itself, and on S3 it is also billed. The nightly audit, which is
-- already listing the bucket for other reasons, writes the authoritative
-- figure and stamps `measured_at`.
--
-- So: increments are cheap and approximate, measurements are exact and daily,
-- and the column that says which you are looking at is `measured_at`. A
-- workspace that existed before this migration reads as zero until its first
-- audit — deliberately, because backfilling a number nothing observed would
-- turn a guess into data, and the audit is a day away at most. Operators who
-- want it sooner can POST /api/admin/storage/audit.
--
-- No foreign key to workspaces, for the same reason orphan_objects has none:
-- the row outlives the workspace by exactly as long as it takes the sweep to
-- delete the objects, and a cascade would drop the accounting for the bytes
-- that are still there.
CREATE TABLE IF NOT EXISTS workspace_storage (
  workspace_id text PRIMARY KEY,
  -- bigint, not integer: 2 GB is a single video, never mind a workspace.
  bytes bigint NOT NULL DEFAULT 0,
  objects integer NOT NULL DEFAULT 0,
  -- When a listing last established these numbers. NULL means the figures are
  -- accumulated increments that have never been checked against the store.
  measured_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
