-- Nested records (legacy parent/child data records, prts chains).
-- Entries of a nested table (a types row whose parent is another object
-- node) carry the parent entry's id. No FK: entries is hash-partitioned
-- and self-referencing FKs across partitions aren't supported; integrity
-- is enforced in the API layer.
ALTER TABLE entries ADD COLUMN IF NOT EXISTS parent_id uuid;
CREATE INDEX IF NOT EXISTS entries_parent_idx ON entries (workspace_id, parent_id)
  WHERE parent_id IS NOT NULL;
