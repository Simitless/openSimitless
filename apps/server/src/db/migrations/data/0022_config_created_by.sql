-- Creation attribution for configuration objects (legacy `by` alongside `on`).
--
-- Migration 0018 added `updated_by` to the config tables but never added
-- `created_by`, leaving a half-answer: we could say who last CHANGED a
-- dashboard but not who MADE it. Entries and applications already carry the
-- full legacy quartet (on / by / mod_on / mod_by); this brings the remaining
-- config tables in line.
--
-- `connectors` additionally had no modification tracking at all.
ALTER TABLE types          ADD COLUMN IF NOT EXISTS created_by uuid;
ALTER TABLE dashboards     ADD COLUMN IF NOT EXISTS created_by uuid;
ALTER TABLE workflows      ADD COLUMN IF NOT EXISTS created_by uuid;
ALTER TABLE doc_templates  ADD COLUMN IF NOT EXISTS created_by uuid;
ALTER TABLE connectors     ADD COLUMN IF NOT EXISTS created_by uuid;

ALTER TABLE connectors
  ADD COLUMN IF NOT EXISTS updated_by uuid,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
