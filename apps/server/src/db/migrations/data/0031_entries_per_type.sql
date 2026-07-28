-- M61 step 5b: records move out of the shared `entries` table and into the
-- table their type owns.
--
-- Step 5a created `ent_<typeId>` with every type and dropped it with the type,
-- but nothing read or wrote them; every record still lived in `entries`,
-- discriminated by `type_id`. This is the move, and it cannot be split from the
-- code change: a row lives in one table or the other, and a half-moved data
-- path reads EMPTY rather than failing (docs/DESIGN-STORAGE.md §9b).
--
-- Why per-type tables at all is §3: partial indexes on a shared table charge
-- every insert for every other table's fields (15x slower at ~5,000 of them),
-- and LIST partitioning charges query planning against the total partition
-- count (9ms per query at 2,000). A query that names its table pays for nothing
-- else — 0.25ms planning with 5,000 tables present.
--
-- Schema-relative throughout, because this replays into every workspace schema:
-- nothing here names a schema, `%I` identifiers resolve through `search_path`,
-- and no extension or schema of its own is created. `migrations.test.ts`
-- enforces all three — including, as it happens, against writing those two
-- statement names in a comment.

DO $$
DECLARE
  t RECORD;
  table_name text;
BEGIN
  -- Types created before step 5a have no table of their own yet, so this
  -- creates any that are missing before copying into them. The shape is
  -- `entries` minus `type_id` — a column whose only job was discriminating
  -- rows that now live apart — and the scope index loses it for the same
  -- reason. IF NOT EXISTS keeps the ones step 5a already made untouched.
  FOR t IN SELECT id FROM types WHERE kind = 'object' ORDER BY id LOOP
    table_name := 'ent_' || t.id;

    EXECUTE format($ddl$
      CREATE TABLE IF NOT EXISTS %I (
        id text NOT NULL,
        workspace_id text NOT NULL,
        app_id text NOT NULL,
        parent_id text,
        data jsonb NOT NULL DEFAULT '{}',
        search tsvector GENERATED ALWAYS AS (jsonb_to_tsvector('simple', data, '["string"]')) STORED,
        i18n jsonb NOT NULL DEFAULT '{}',
        created_by text,
        updated_by text,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (workspace_id, id)
      )
    $ddl$, table_name);

    EXECUTE format(
      'CREATE INDEX IF NOT EXISTS %I ON %I (workspace_id, app_id, updated_at DESC)',
      table_name || '_scope', table_name);
    EXECUTE format(
      'CREATE INDEX IF NOT EXISTS %I ON %I USING gin (data jsonb_path_ops)',
      table_name || '_data', table_name);
    EXECUTE format(
      'CREATE INDEX IF NOT EXISTS %I ON %I USING gin (search)',
      table_name || '_search', table_name);

    -- `search` is generated on both sides, so it is neither read nor written.
    -- ON CONFLICT DO NOTHING makes a re-run after a partial failure converge
    -- rather than collide on the primary key.
    EXECUTE format($copy$
      INSERT INTO %I
        (id, workspace_id, app_id, parent_id, data, i18n,
         created_by, updated_by, created_at, updated_at)
      SELECT id, workspace_id, app_id, parent_id, data, i18n,
             created_by, updated_by, created_at, updated_at
      FROM entries
      WHERE type_id = %L
      ON CONFLICT (workspace_id, id) DO NOTHING
    $copy$, table_name, t.id);
  END LOOP;
END $$;

-- Rows whose `type_id` names no `types` row go with the table.
--
-- They are already unreachable: with no type there are no field definitions, so
-- nothing can decode their `data` or render them, and no route can reach them.
-- Said plainly rather than left implicit, because a migration that drops a
-- table is the wrong place for a silent assumption.
DROP TABLE entries;
