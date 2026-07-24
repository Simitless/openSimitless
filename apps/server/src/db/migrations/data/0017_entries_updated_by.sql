-- Modifier tracking (legacy `modby`): completes the on/by/mod/modby audit quad.
-- We already had created_at (`on`), created_by (`by`), updated_at (`mod`);
-- this adds the missing "who last modified" column. NULL for rows never
-- updated since the column was added, and for system/legacy writes.
ALTER TABLE entries
  ADD COLUMN IF NOT EXISTS updated_by uuid;
