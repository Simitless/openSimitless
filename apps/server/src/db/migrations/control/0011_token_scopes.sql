-- M38 (risk workstream R1): scoped API tokens.
-- workspace_id NULL = every workspace the user can access (M33 behaviour);
-- read_only tokens may only perform GET/HEAD requests.
ALTER TABLE api_tokens
  ADD COLUMN IF NOT EXISTS workspace_id uuid REFERENCES workspaces(id) ON DELETE CASCADE;
ALTER TABLE api_tokens
  ADD COLUMN IF NOT EXISTS read_only boolean NOT NULL DEFAULT false;
