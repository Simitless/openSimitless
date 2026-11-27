-- B130 — a session created on a custom domain is good for that domain's
-- workspace, and for nothing else.
--
-- A custom domain is a hostname its tenant controls: they proved they hold its
-- DNS, and they still hold it. A session cookie set on that name can be
-- collected by whoever answers on it — the tenant, or somebody who has taken
-- the name over — and until now a session was tied to nothing, so that cookie
-- was the person's whole account: every workspace they belong to, their
-- account settings, any other tenant's portal.
--
-- NULL is a session made on the platform's own host and means what a session
-- always meant. Existing rows are NULL, which is correct for the ones made on
-- the platform's host; the product is unreleased, so there are none of the
-- other kind to find.
--
-- The foreign key cascades: a session that exists only for a workspace goes
-- with it.
ALTER TABLE sessions
  ADD COLUMN scope_workspace_id text REFERENCES workspaces(id) ON DELETE CASCADE;
ALTER TABLE sessions ADD COLUMN scope_domain text;
