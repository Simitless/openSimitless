-- M48: external end-user portals. An app_grant links a (Better Auth) user to a
-- specific application as an external "portal" user — distinct from workspace
-- membership. A portal user has NO workspace_members row, so every existing
-- workspace/app route already denies them; they reach data only through the
-- /portal routes, gated by this grant + row-level security (own rows only).
CREATE TABLE IF NOT EXISTS app_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  app_id uuid NOT NULL,
  role text NOT NULL DEFAULT 'portal',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, workspace_id, app_id)
);
CREATE INDEX IF NOT EXISTS app_grants_user_idx ON app_grants (user_id);
CREATE INDEX IF NOT EXISTS app_grants_app_idx ON app_grants (workspace_id, app_id);
