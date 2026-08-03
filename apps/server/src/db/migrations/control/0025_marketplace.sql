-- B29 — Marketplace: publish an app, another workspace installs a fresh copy.
-- One listing per source app; `definition` is a snapshot refreshed on
-- republish, so installing never touches the source app or its live data.
CREATE TABLE IF NOT EXISTS marketplace_listings (
  id text PRIMARY KEY,
  workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  app_id text NOT NULL UNIQUE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'other',
  definition jsonb NOT NULL,
  published_by text REFERENCES users(id) ON DELETE SET NULL,
  install_count integer NOT NULL DEFAULT 0,
  published_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- The gallery's default listing order (newest first) and category filter.
CREATE INDEX IF NOT EXISTS marketplace_listings_published_idx ON marketplace_listings(published_at DESC);
CREATE INDEX IF NOT EXISTS marketplace_listings_category_idx ON marketplace_listings(category);
