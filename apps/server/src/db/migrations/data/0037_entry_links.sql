-- M60 P2 — backlinks: what points at a record.
--
-- Derived from the bodies and comments that are the truth, written down when
-- the reference is written because reading it the other way round means a scan
-- of every table in the app (M61 gave each type its own).
CREATE TABLE IF NOT EXISTS entry_links (
  id                text PRIMARY KEY,
  workspace_id      text NOT NULL,
  app_id            text NOT NULL,
  source_entry_id   text NOT NULL,
  source_type_id    text NOT NULL,
  source_comment_id text,
  target_entry_id   text NOT NULL,
  target_type_id    text NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now()
);

-- The read: everything pointing at one record, newest first.
CREATE INDEX IF NOT EXISTS entry_links_target_idx
  ON entry_links (workspace_id, target_entry_id, created_at DESC);

-- The write: a source's rows are replaced wholesale on every save, so this is
-- hit at least as often as the read.
CREATE INDEX IF NOT EXISTS entry_links_source_idx
  ON entry_links (workspace_id, source_entry_id);

-- A comment's own rows go when the comment does.
CREATE INDEX IF NOT EXISTS entry_links_comment_idx
  ON entry_links (workspace_id, source_comment_id);

-- An app purge deletes by app; a workspace purge drops the whole schema.
CREATE INDEX IF NOT EXISTS entry_links_app_idx ON entry_links (workspace_id, app_id);
