-- Editable app slugs + old-slug redirects (legacy `urlid` + `pastid`): the
-- previous slug is kept here when an app's slug changes, so old links resolve.
ALTER TABLE applications
  ADD COLUMN IF NOT EXISTS past_slugs jsonb NOT NULL DEFAULT '[]'::jsonb;
