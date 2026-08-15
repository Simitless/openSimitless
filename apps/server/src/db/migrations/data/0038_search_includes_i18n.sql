-- M58 P2: the search vector learns the translations.
--
-- `search` was generated from `data` alone, so a record whose French title
-- was the only place a word appeared could not be found by it — the maker
-- typed the translation in, the pill row displayed it, and search stayed
-- blind to it. Every consumer of the column wants "match anywhere" (⌘K, the
-- in-table q, the relation picker), so the vector now concatenates `data`'s
-- and `i18n`'s — one combined column and one GIN index rather than a second
-- of each, because nothing searches only translations, and the `simple`
-- config is already language-agnostic so there is no stemming to keep apart.
--
-- A generated column's expression cannot be altered in place: drop and
-- re-add, which rewrites the table and rebuilds the vector from the rows —
-- exactly what a backfill would have had to do anyway. Dropping the column
-- takes its index with it, so the index is recreated by its original name.
--
-- Schema-relative throughout: this replays into every workspace schema, so
-- nothing here names a schema and `%I` identifiers resolve through
-- `search_path`. New tables get the combined expression from
-- `createTypeTableStatements`, which was changed in the same commit.

DO $$
DECLARE
  t RECORD;
BEGIN
  FOR t IN
    SELECT c.relname AS table_name
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = current_schema()
       AND c.relkind = 'r'
       AND c.relname LIKE 'ent\_%'
  LOOP
    EXECUTE format('ALTER TABLE %I DROP COLUMN IF EXISTS search', t.table_name);
    EXECUTE format(
      $ddl$ALTER TABLE %I ADD COLUMN search tsvector GENERATED ALWAYS AS (
        jsonb_to_tsvector('simple', data, '["string"]')
        || jsonb_to_tsvector('simple', i18n, '["string"]')
      ) STORED$ddl$,
      t.table_name
    );
    EXECUTE format('CREATE INDEX %I ON %I USING gin (search)', t.table_name || '_search', t.table_name);
  END LOOP;
END $$;
