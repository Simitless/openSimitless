-- M24: per-table default perspective (legacy defaultPerspective).
ALTER TABLE perspectives ADD COLUMN IF NOT EXISTS is_default boolean NOT NULL DEFAULT false;
