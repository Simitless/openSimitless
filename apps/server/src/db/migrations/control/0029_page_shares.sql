-- M60 P2 — publishing a page.
--
-- Deliberately shaped like `perspective_shares`: an unguessable token IS the
-- capability, granted by a member on purpose. What differs is what the token
-- grants, and that is narrow — the page's own title and body prose, nothing
-- else. A page share never grants data access; embedded live data is resolved
-- against the shares that data already has in its own right.
CREATE TABLE IF NOT EXISTS page_shares (
  token text PRIMARY KEY,
  workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  app_id text NOT NULL,
  -- The page's table and row. Both, because a row id is only meaningful
  -- against the table that holds it (one table per type since M61).
  page_type_id text NOT NULL,
  page_id text NOT NULL,
  created_by text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- One live share per page: re-publishing replaces rather than accumulates, so
-- revoking is unambiguous — there is never a second token still in the wild.
CREATE UNIQUE INDEX IF NOT EXISTS page_shares_page_idx ON page_shares (page_id);
