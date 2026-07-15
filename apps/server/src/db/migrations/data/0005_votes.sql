-- Per-user vote tracking (legacy voting/cumulvote metadata). The field
-- value on the entry stays the AGGREGATE (sum), recomputed on each cast;
-- this table remembers who voted what so users can change their vote.
CREATE TABLE IF NOT EXISTS entry_votes (
  workspace_id uuid NOT NULL,
  entry_id uuid NOT NULL,
  field_id uuid NOT NULL,
  user_id uuid NOT NULL,
  value integer NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, entry_id, field_id, user_id)
);
