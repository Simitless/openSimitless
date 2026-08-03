-- B15 guest capture (legacy Prospects): visitor contact details collected by
-- an open app's interstitial. Lead capture for the app owner — a row exists
-- even when the visitor never creates an account (user_id NULL).
CREATE TABLE IF NOT EXISTS prospects (
  id text PRIMARY KEY,
  workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  app_id text NOT NULL,
  name text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  origin text NOT NULL DEFAULT 'openApp',
  user_id text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- The owner's list reads one app's captures, newest first.
CREATE INDEX IF NOT EXISTS prospects_app_idx ON prospects(app_id, created_at DESC);
