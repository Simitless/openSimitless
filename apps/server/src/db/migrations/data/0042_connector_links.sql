-- B173 — which record here is which record there, for a connector that keeps
-- both sides in step.
CREATE TABLE IF NOT EXISTS connector_links (
  connector_id text NOT NULL REFERENCES connectors (id) ON DELETE CASCADE,
  -- The service's own id for its record.
  remote_id    text NOT NULL,
  entry_id     text NOT NULL,
  -- What each side held when they last agreed, field by field, as digests:
  -- enough to tell which side has changed since, and no second copy of
  -- somebody's data to outlive the record.
  agreed       jsonb NOT NULL DEFAULT '{}',
  -- 'here' or 'there' once that side's record is gone. The other is left
  -- alone from then on, and is not made again.
  gone         text,
  PRIMARY KEY (connector_id, remote_id),
  UNIQUE (connector_id, entry_id)
);
