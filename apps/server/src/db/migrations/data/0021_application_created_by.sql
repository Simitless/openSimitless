-- Who created an application. Useful as plain audit ("who added this app?"),
-- and required for the per-user app cap: a compromised account should not be
-- able to generate an unbounded number of apps even where the workspace-wide
-- quota still has room. NULL for apps created before this column existed.
ALTER TABLE applications
  ADD COLUMN IF NOT EXISTS created_by uuid;
