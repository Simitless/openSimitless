-- Audit trail (legacy *_history collections) and webhook logs.

-- One row per entry write: the data snapshot BEFORE the change (created
-- rows store the initial data). Restoring = writing a snapshot back
-- through the normal update path.
CREATE TABLE IF NOT EXISTS entries_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  entry_id uuid NOT NULL,
  type_id uuid NOT NULL,
  action text NOT NULL,             -- created | updated | deleted | restored
  data jsonb NOT NULL,
  changed_by uuid,
  changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS entries_history_entry_idx
  ON entries_history (workspace_id, entry_id, changed_at DESC);

-- Outbound webhook results (legacy webhookslogs).
CREATE TABLE IF NOT EXISTS webhooks_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  app_id uuid NOT NULL,
  workflow_name text NOT NULL,
  url text NOT NULL,
  status integer,                   -- HTTP status, NULL on network error
  error text,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS webhooks_log_app_idx ON webhooks_log (app_id, at DESC);
