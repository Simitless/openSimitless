-- Modifier tracking (legacy `modby`) for the config/schema tables, completing
-- the on/by/mod/modby audit quad beyond `entries` (0017). NULL until first
-- update since the column was added.
ALTER TABLE types         ADD COLUMN IF NOT EXISTS updated_by uuid;
ALTER TABLE applications  ADD COLUMN IF NOT EXISTS updated_by uuid;
ALTER TABLE dashboards    ADD COLUMN IF NOT EXISTS updated_by uuid;
ALTER TABLE perspectives  ADD COLUMN IF NOT EXISTS updated_by uuid;
ALTER TABLE workflows     ADD COLUMN IF NOT EXISTS updated_by uuid;
ALTER TABLE doc_templates ADD COLUMN IF NOT EXISTS updated_by uuid;
