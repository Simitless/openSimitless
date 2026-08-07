-- Storage objects whose owning rows are gone, awaiting deletion.
--
-- Nothing in this platform deleted an uploaded file before this: the storage
-- driver had `put` and no `remove`, so purging a workspace dropped its rows
-- and left every object where it was. Mark-and-sweep rather than deleting
-- inline, for two reasons. A delete the user asked for must not fail because
-- object storage is briefly unreachable; and a bug in the marking is
-- recoverable while the rows are still here, where an inline delete would
-- already be gone.
--
-- Deliberately NO foreign key to workspaces. The commonest reason to mark an
-- object is that its workspace is being purged, and a cascading FK would
-- delete the very rows that record what to clean up.
CREATE TABLE IF NOT EXISTS orphan_objects (
  id text PRIMARY KEY,
  workspace_id text NOT NULL,
  -- The `<workspaceId>/<fileName>` key, as `storageKeyOf` parsed it.
  storage_key text NOT NULL,
  marked_at timestamptz NOT NULL DEFAULT now(),
  -- Set when the object is gone. Rows are kept for a while afterwards so an
  -- operator can see what was removed and when.
  deleted_at timestamptz,
  -- Last failure, if the sweep could not delete it. Retried on the next pass.
  error text,
  attempts integer NOT NULL DEFAULT 0
);

-- The sweep's query: everything not yet deleted, oldest first.
CREATE INDEX IF NOT EXISTS orphan_objects_pending_idx
  ON orphan_objects (marked_at)
  WHERE deleted_at IS NULL;

-- Marking is idempotent: the same object marked twice is one row.
CREATE UNIQUE INDEX IF NOT EXISTS orphan_objects_key_idx ON orphan_objects (storage_key);
