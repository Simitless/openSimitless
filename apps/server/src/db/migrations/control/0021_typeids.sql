-- TypeIDs: every identifier column moves from uuid to text so new rows can
-- carry typed ids (prefix_base32-uuidv7, e.g. app_01h4...). Existing rows
-- keep their bare-uuid ids — valid text keys the validators accept forever.
-- FK constraints must come off before the type change and go back after,
-- so both sides flip together.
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
    WHERE contype = 'f' AND connamespace = 'public'::regnamespace
  LOOP
    defs := defs || format('ALTER TABLE %s ADD CONSTRAINT %I %s', fk.tbl, fk.conname, fk.condef);
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', fk.tbl, fk.conname);
  END LOOP;

  FOR col IN
    SELECT table_name, column_name
    FROM information_schema.columns
    WHERE table_schema = 'public' AND data_type = 'uuid'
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
