-- AI usage accounting: one row per completion (see modules/aiUsage.ts).
-- Budgets are enforced from this table, and /admin reports from it.
CREATE TABLE IF NOT EXISTS ai_usage (
  id text PRIMARY KEY,
  workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id text REFERENCES users(id) ON DELETE SET NULL,
  feature text NOT NULL,
  model text NOT NULL DEFAULT '',
  input_tokens integer NOT NULL DEFAULT 0,
  output_tokens integer NOT NULL DEFAULT 0,
  at timestamptz NOT NULL DEFAULT now()
);
-- The budget query is "tokens for this workspace since midnight".
CREATE INDEX IF NOT EXISTS ai_usage_workspace_at_idx ON ai_usage(workspace_id, at);
