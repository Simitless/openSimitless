-- B6 P2 — SCIM provisioning: one directory connection per workspace.
--
-- A SCIM token is NOT a person's token, which is why it does not reuse
-- `api_tokens`. It acts as the directory itself: the members it adds and
-- removes are the directory's decisions, not an employee's, and a personal
-- token would attribute them to whoever happened to create it — and would
-- cascade-delete provisioning the day that person's account went away, which
-- is precisely the day an IdP is most likely to be deprovisioning people.
--
-- `default_role` is the workspace role a provisioned member gets. SCIM has no
-- concept of this product's roles and the standard's `roles` attribute is
-- free-form, so the mapping lives here where an admin can see and change it,
-- rather than being inferred from whatever strings an IdP happens to send.
CREATE TABLE IF NOT EXISTS scim_connections (
  id text PRIMARY KEY,
  workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name text NOT NULL,
  -- SHA-256, like api_tokens: the plaintext is shown once at creation and
  -- never again, so a leaked database does not hand over directory access.
  token_hash text NOT NULL UNIQUE,
  default_role text NOT NULL DEFAULT 'member',
  created_by text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz
);

-- A workspace's connections are listed together, and the token lookup on
-- every SCIM request goes through the unique index on token_hash above.
CREATE INDEX IF NOT EXISTS scim_connections_workspace
  ON scim_connections (workspace_id);
