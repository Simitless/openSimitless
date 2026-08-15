-- M48: organisations for portal end-users, and the grant's place in one.
--
-- An org belongs to ONE app's portal rather than to the workspace: orgs are
-- a portal concept, and the same company reaching two of a workspace's apps
-- is two organisations — the same reasoning that put the content-language
-- preference on the grant rather than the account.
CREATE TABLE IF NOT EXISTS portal_orgs (
  id text PRIMARY KEY,
  workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  app_id text NOT NULL,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS portal_orgs_scope ON portal_orgs (workspace_id, app_id);

-- Nullable: an end-user without an organisation is the ordinary case, and
-- ON DELETE SET NULL so removing an org leaves its people with access —
-- losing the group must not silently revoke the relationship.
ALTER TABLE app_grants
  ADD COLUMN IF NOT EXISTS org_id text REFERENCES portal_orgs(id) ON DELETE SET NULL;
