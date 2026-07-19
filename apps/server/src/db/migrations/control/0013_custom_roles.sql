-- M56: named custom roles (additive capability grants) + member assignment.

CREATE TABLE IF NOT EXISTS custom_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name text NOT NULL,
  base_role text NOT NULL DEFAULT 'member',
  capabilities jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS custom_roles_workspace_idx ON custom_roles (workspace_id);

ALTER TABLE workspace_members
  ADD COLUMN IF NOT EXISTS custom_role_id uuid
  REFERENCES custom_roles(id) ON DELETE SET NULL;
