-- B147: an address the maker has let into one app's portal, ahead of its
-- owner signing in.
--
-- Keyed by the address, because the person usually has no account yet. No
-- token and no expiry: the row is an entry on an allow-list, what lets
-- somebody in is proving the address by signing in, and it is revoked by
-- deleting it. Spent (deleted) as it becomes an app_grants row.
--
-- app_id has no foreign key, as app_grants.app_id has none: the app is in
-- the workspace's own database. The app's purge deletes these rows.
CREATE TABLE IF NOT EXISTS portal_invitations (
  id text PRIMARY KEY,
  workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  app_id text NOT NULL,
  -- Lower-cased and trimmed by the server before it is stored.
  email text NOT NULL,
  -- ON DELETE SET NULL, as on the grant: removing an organisation must not
  -- withdraw an invitation, only the group it would have joined.
  org_id text REFERENCES portal_orgs(id) ON DELETE SET NULL,
  role text NOT NULL DEFAULT 'member',
  invited_by text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_sent_at timestamptz,
  CONSTRAINT portal_invitations_address UNIQUE (workspace_id, app_id, email)
);

-- Redeeming asks "is there an invitation for one of these addresses?".
CREATE INDEX IF NOT EXISTS portal_invitations_email ON portal_invitations (email);
