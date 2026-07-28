-- M61 step 1: give every field a short storage key.
--
-- JSONB repeats key names in every row, and field ids are 28-character
-- TypeIDs, so keying values by field id spends about half the table on the
-- same strings: measured at 500k rows x 5 fields, 144 MB by field id against
-- 74 MB by 'a'..'e'.
--
-- This migration only *issues* the keys. Record values are still written under
-- the field id; flipping the encoding rewrites every read and write of record
-- data, which is the same sweep the table-per-type step performs, so the two
-- land together (docs/DESIGN-STORAGE.md §9).

ALTER TABLE types ADD COLUMN IF NOT EXISTS storage_key text;

-- Unique within a parent table. Tables themselves (kind='object') hold no
-- values of their own and get no key, hence the partial predicate.
CREATE UNIQUE INDEX IF NOT EXISTS types_storage_key_idx
  ON types (workspace_id, parent_id, storage_key)
  WHERE storage_key IS NOT NULL;

-- Backfill in creation order within each table. No-op on an empty database.
WITH numbered AS (
  SELECT id,
         workspace_id,
         parent_id,
         row_number() OVER (
           PARTITION BY workspace_id, parent_id
           ORDER BY sort_order, created_at, id
         ) AS n
  FROM types
  WHERE kind <> 'object' AND parent_id IS NOT NULL AND storage_key IS NULL
)
UPDATE types t
SET storage_key = (
  -- bijective base-26: 1 -> a, 26 -> z, 27 -> aa
  WITH RECURSIVE digits(rest, acc) AS (
    SELECT numbered.n, ''::text
    UNION ALL
    SELECT (rest - 1) / 26, chr(97 + ((rest - 1) % 26)::int) || acc
    FROM digits WHERE rest > 0
  )
  SELECT acc FROM digits WHERE rest = 0
)
FROM numbered
WHERE t.id = numbered.id;

-- High-water mark per table, so a key is never reissued after its field is
-- deleted: values orphaned in existing rows would otherwise be read as
-- whichever field received the key next.
UPDATE types parent
SET config = parent.config || jsonb_build_object('keyHighWater', child.issued)
FROM (
  SELECT parent_id, count(*) AS issued
  FROM types
  WHERE kind <> 'object' AND parent_id IS NOT NULL AND storage_key IS NOT NULL
  GROUP BY parent_id
) child
WHERE parent.id = child.parent_id;
