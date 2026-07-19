-- M49: custom domains — a hostname that resolves to one application.

CREATE TABLE IF NOT EXISTS custom_domains (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  app_id uuid NOT NULL,
  domain text NOT NULL UNIQUE,
  verification_token text NOT NULL,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS custom_domains_workspace_idx ON custom_domains (workspace_id);
CREATE INDEX IF NOT EXISTS custom_domains_app_idx ON custom_domains (app_id);
