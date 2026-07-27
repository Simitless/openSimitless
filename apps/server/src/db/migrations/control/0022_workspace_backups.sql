-- Scheduled workspace backups: the snapshot catalog. Archives live in
-- backup storage (S3 or BACKUPS_DIR); these rows are what the settings
-- screen lists, what rotation prunes, and where failures surface.
CREATE TABLE IF NOT EXISTS workspace_backups (
  id text PRIMARY KEY,
  workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  status text NOT NULL,
  trigger text NOT NULL DEFAULT 'scheduled',
  location text,
  bytes bigint NOT NULL DEFAULT 0,
  app_count integer NOT NULL DEFAULT 0,
  entry_count integer NOT NULL DEFAULT 0,
  error text,
  taken_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS workspace_backups_ws_idx ON workspace_backups(workspace_id, taken_at);
