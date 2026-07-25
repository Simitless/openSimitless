-- Configuration history: a restorable, tamper-evident version trail for an
-- app's CONFIGURATION, mirroring what entries_history does for record data.
--
-- Until now a schema/dashboard/workflow change left only an audit-log line
-- ("Alice edited the schema") — you could not diff it, restore it, or show an
-- auditor what the app looked like on a past date. Each row snapshots the whole
-- portable definition, so one mechanism gives diff + restore + the M41
-- certification story.
--
-- chain_hash chains per app: sha256(previous || row), same scheme as
-- entries_history, so a deleted or rewritten version breaks the chain.
CREATE TABLE IF NOT EXISTS config_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  app_id uuid NOT NULL,
  -- What triggered the snapshot, e.g. "type.created", "dashboard.updated".
  action text NOT NULL,
  -- The canonical digest of `definition` (same function as the M41 attestation),
  -- so "did the configuration actually change?" is a cheap comparison.
  digest text NOT NULL,
  definition jsonb NOT NULL,
  changed_by uuid,
  chain_hash text,
  changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS config_history_app_idx
  ON config_history (workspace_id, app_id, changed_at DESC);
