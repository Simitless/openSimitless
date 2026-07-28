-- TypeIDs: every identifier column moves from uuid to text so new rows can
-- carry typed ids (prefix_base32-uuidv7, e.g. app_01h4...). Existing rows
-- keep their bare-uuid ids — valid text keys the validators accept forever.
--
-- `entries` is hash-partitioned BY workspace_id, and Postgres cannot retype
-- a partition-key column — so that one table is rebuilt (same shape, text
-- keys, same 16 hash partitions) and its rows copied across. Everything
-- else converts in place.

CREATE TABLE entries_typeid (
  id text NOT NULL,
  workspace_id text NOT NULL,
  app_id text NOT NULL,
  type_id text NOT NULL,
  parent_id text,
  data jsonb NOT NULL DEFAULT '{}',
  search tsvector GENERATED ALWAYS AS (jsonb_to_tsvector('simple', data, '["string"]')) STORED,
  i18n jsonb NOT NULL DEFAULT '{}',
  created_by text,
  updated_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, id)
) PARTITION BY HASH (workspace_id);

DO $$
BEGIN
  FOR i IN 0..15 LOOP
    EXECUTE format(
      'CREATE TABLE IF NOT EXISTS entries_typeid_p%s PARTITION OF entries_typeid FOR VALUES WITH (MODULUS 16, REMAINDER %s)',
      i, i
    );
  END LOOP;
END $$;

INSERT INTO entries_typeid
  (id, workspace_id, app_id, type_id, parent_id, data, i18n, created_by, updated_by, created_at, updated_at)
SELECT id::text, workspace_id::text, app_id::text, type_id::text, parent_id::text,
       data, i18n, created_by::text, updated_by::text, created_at, updated_at
FROM entries;

DROP TABLE entries;
ALTER TABLE entries_typeid RENAME TO entries;
DO $$
BEGIN
  FOR i IN 0..15 LOOP
    EXECUTE format('ALTER TABLE entries_typeid_p%s RENAME TO entries_p%s', i, i);
  END LOOP;
END $$;

CREATE INDEX IF NOT EXISTS entries_scope_idx ON entries (workspace_id, app_id, type_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS entries_data_idx ON entries USING gin (data jsonb_path_ops);
CREATE INDEX IF NOT EXISTS entries_search_idx ON entries USING gin (search);
CREATE INDEX IF NOT EXISTS entries_parent_idx ON entries (workspace_id, parent_id)
  WHERE parent_id IS NOT NULL;

-- Every remaining uuid column converts in place (FKs off first, back after).
DO $$
DECLARE
  fk RECORD;
  col RECORD;
  def text;
  defs text[] := '{}';
BEGIN
  FOR fk IN
    SELECT conrelid::regclass AS tbl, conname, pg_get_constraintdef(oid) AS condef
    FROM pg_constraint
    WHERE contype = 'f' AND connamespace = current_schema()::regnamespace
  LOOP
    defs := defs || format('ALTER TABLE %s ADD CONSTRAINT %I %s', fk.tbl, fk.conname, fk.condef);
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', fk.tbl, fk.conname);
  END LOOP;

  FOR col IN
    SELECT table_name, column_name
    FROM information_schema.columns
    WHERE table_schema = current_schema() AND data_type = 'uuid'
  LOOP
    EXECUTE format('ALTER TABLE %I ALTER COLUMN %I DROP DEFAULT', col.table_name, col.column_name);
    EXECUTE format(
      'ALTER TABLE %I ALTER COLUMN %I TYPE text USING %I::text',
      col.table_name, col.column_name, col.column_name
    );
  END LOOP;

  FOREACH def IN ARRAY defs LOOP
    EXECUTE def;
  END LOOP;
END $$;
