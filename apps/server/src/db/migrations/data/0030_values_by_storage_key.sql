-- M61 step 3: record values move from being keyed by field id to being keyed
-- by the field's short storage key.
--
-- JSONB repeats every key name in every row, and field ids are 28-character
-- TypeIDs, so roughly half of a table was field-id strings: 144MB against 74MB
-- for the same 500k rows × 5 fields (DESIGN-STORAGE.md §4). The keys were
-- issued in step 1; this rewrites the values to use them.
--
-- The rename is driven by `types`, which holds one row per field with its
-- `storage_key`, so no key mapping is hard-coded here. A field with no key
-- issued is left alone — its values keep their field id, which is what
-- `storageKeyOf` falls back to.
--
-- Keys with no matching field are carried across untouched rather than
-- dropped: a value orphaned by a deleted field, or written before its key
-- existed, must survive a migration whose job is to rename things.

-- entries.data
UPDATE entries e
SET data = remapped.data
FROM (
  SELECT
    inner_e.id AS entry_id,
    inner_e.workspace_id AS workspace_id,
    jsonb_object_agg(COALESCE(t.storage_key, kv.key), kv.value) AS data
  FROM entries inner_e
  CROSS JOIN LATERAL jsonb_each(inner_e.data) AS kv(key, value)
  LEFT JOIN types t
    ON t.id = kv.key
   AND t.workspace_id = inner_e.workspace_id
   AND t.parent_id = inner_e.type_id
  GROUP BY inner_e.id, inner_e.workspace_id
) AS remapped
WHERE e.id = remapped.entry_id
  AND e.workspace_id = remapped.workspace_id
  AND e.data <> '{}'::jsonb;

-- entries.i18n is one level deeper: lang → field id → value.
UPDATE entries e
SET i18n = remapped.i18n
FROM (
  SELECT
    inner_e.id AS entry_id,
    inner_e.workspace_id AS workspace_id,
    jsonb_object_agg(lang.key, lang.remapped_values) AS i18n
  FROM entries inner_e
  CROSS JOIN LATERAL (
    SELECT
      outer_kv.key,
      (
        SELECT jsonb_object_agg(COALESCE(t.storage_key, kv.key), kv.value)
        FROM jsonb_each(outer_kv.value) AS kv(key, value)
        LEFT JOIN types t
          ON t.id = kv.key
         AND t.workspace_id = inner_e.workspace_id
         AND t.parent_id = inner_e.type_id
      ) AS remapped_values
    FROM jsonb_each(inner_e.i18n) AS outer_kv(key, value)
  ) AS lang
  GROUP BY inner_e.id, inner_e.workspace_id
) AS remapped
WHERE e.id = remapped.entry_id
  AND e.workspace_id = remapped.workspace_id
  AND e.i18n <> '{}'::jsonb;

-- entries_history holds the same stored shape (it is always read back with the
-- type in hand), so it is renamed the same way.
UPDATE entries_history h
SET data = remapped.data
FROM (
  SELECT
    inner_h.id AS history_id,
    jsonb_object_agg(COALESCE(t.storage_key, kv.key), kv.value) AS data
  FROM entries_history inner_h
  CROSS JOIN LATERAL jsonb_each(inner_h.data) AS kv(key, value)
  LEFT JOIN types t
    ON t.id = kv.key
   AND t.workspace_id = inner_h.workspace_id
   AND t.parent_id = inner_h.type_id
  GROUP BY inner_h.id
) AS remapped
WHERE h.id = remapped.history_id
  AND h.data <> '{}'::jsonb;
