-- Editable slugs + old-slug redirects (legacy `urlid` + `pastid`): when a
-- workspace slug changes, the previous slug is retained here so old links keep
-- resolving. Array of prior slugs, most-recent last.
ALTER TABLE workspaces
  ADD COLUMN IF NOT EXISTS past_slugs jsonb NOT NULL DEFAULT '[]'::jsonb;
