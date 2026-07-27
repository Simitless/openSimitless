-- App labels/categories: a workspace that accumulates many apps needs a way to
-- group them (e.g. "HR", "Client work", "Archived") and filter the app list by
-- category. Stored as a JSONB array of short strings on the app itself, so a
-- label needs no separate table and travels with app export/import.
ALTER TABLE applications
  ADD COLUMN IF NOT EXISTS labels jsonb NOT NULL DEFAULT '[]'::jsonb;
