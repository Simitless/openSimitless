-- B168 — the emails a record was part of, for its timeline.
--
-- `email_log` in the control database is the operator's: every message the
-- platform sent, with no idea which record it was about. This is the record's:
-- one row per record a message covered, so a grouped email (B166) shows on
-- each of its invoices.
CREATE TABLE IF NOT EXISTS entry_emails (
  id           text PRIMARY KEY,
  workspace_id text NOT NULL,
  app_id       text NOT NULL,
  type_id      text NOT NULL,
  entry_id     text NOT NULL,
  recipient    text NOT NULL,
  subject      text NOT NULL,
  body         text NOT NULL,
  files        jsonb NOT NULL DEFAULT '[]',
  -- sent, logged (no mail server is set up) or failed.
  status       text NOT NULL,
  error        text,
  -- A person's id, or a workflow's: the same rule as entries_history.
  sent_by      text,
  at           timestamptz NOT NULL DEFAULT now()
);

-- The one read there is: a record's own, newest first.
CREATE INDEX IF NOT EXISTS entry_emails_entry_idx
  ON entry_emails (workspace_id, entry_id, at DESC);

-- An app purge deletes by app.
CREATE INDEX IF NOT EXISTS entry_emails_app_idx ON entry_emails (workspace_id, app_id);
