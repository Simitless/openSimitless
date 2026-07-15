-- User activity log (legacy usersActions/usershistory) and email send
-- history (legacy emailhistory/emailsent).

CREATE TABLE IF NOT EXISTS user_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  workspace_id uuid REFERENCES workspaces(id) ON DELETE CASCADE,
  kind text NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}',
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS user_actions_workspace_idx ON user_actions (workspace_id, at DESC);

CREATE TABLE IF NOT EXISTS email_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient text NOT NULL,
  subject text NOT NULL,
  status text NOT NULL,             -- sent | logged | failed
  error text,
  at timestamptz NOT NULL DEFAULT now()
);
