-- B26: server error history for the admin error-log screen (legacy errors
-- collection). Only unexpected (5xx) errors are recorded.
CREATE TABLE IF NOT EXISTS error_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  method text NOT NULL DEFAULT '',
  path text NOT NULL DEFAULT '',
  message text NOT NULL,
  stack text,
  user_id uuid,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS error_log_at_idx ON error_log(at);
