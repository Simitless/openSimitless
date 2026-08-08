-- M60 P2 — comments on a record (and therefore on a page, which is one).
--
-- One table per workspace schema carrying `type_id`, the same shape
-- `entries_history` takes and for the same reason: since M61 every type owns
-- its own table, so an entry id alone does not say where its record lives.
CREATE TABLE IF NOT EXISTS entry_comments (
  id           text PRIMARY KEY,
  workspace_id text NOT NULL,
  app_id       text NOT NULL,
  type_id      text NOT NULL,
  entry_id     text NOT NULL,
  parent_id    text,
  body         text NOT NULL,
  author_id    text,
  resolved_at  timestamptz,
  resolved_by  text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

-- The only read there is: one record's thread, oldest first. Covering the sort
-- as well as the lookup, because a comment panel opens with every load of a
-- record that has one.
CREATE INDEX IF NOT EXISTS entry_comments_entry_idx
  ON entry_comments (workspace_id, entry_id, created_at);

-- An app purge deletes by app; a workspace purge drops the whole schema.
CREATE INDEX IF NOT EXISTS entry_comments_app_idx ON entry_comments (workspace_id, app_id);
