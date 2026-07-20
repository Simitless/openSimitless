-- Public perspective shares (legacy perspective publications).
-- Tokens live in the control plane so a public link can be resolved to
-- the right workspace database without knowing the workspace up front.
CREATE TABLE IF NOT EXISTS perspective_shares (
  token text PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  perspective_id uuid NOT NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS perspective_shares_perspective_idx
  ON perspective_shares (perspective_id);
