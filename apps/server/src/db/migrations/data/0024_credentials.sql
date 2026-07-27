-- Workspace credentials: encrypted API keys referenced by name from
-- enrichment/connector configs, never stored inside those configs.
CREATE TABLE IF NOT EXISTS credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  name text NOT NULL,
  ciphertext text NOT NULL,
  hint text NOT NULL DEFAULT '',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT credentials_workspace_name_unique UNIQUE (workspace_id, name)
);
CREATE INDEX IF NOT EXISTS credentials_workspace_idx ON credentials (workspace_id);
