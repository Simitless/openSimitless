-- Perspective ownership + workspace sharing (legacy `by` + `public`).
-- A perspective is private to its owner unless shared, in which case every
-- workspace member sees it in their telescope dropdown. Pre-existing
-- perspectives have a NULL owner and stay visible to all (legacy behaviour).
ALTER TABLE perspectives
  ADD COLUMN IF NOT EXISTS created_by uuid,
  ADD COLUMN IF NOT EXISTS is_shared boolean NOT NULL DEFAULT false;
