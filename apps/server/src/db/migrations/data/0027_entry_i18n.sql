-- M58 per-record multilingual content (legacy i18n.<lang>.<field>):
-- translations live beside the default-language data, keyed lang → fieldId.
ALTER TABLE entries
  ADD COLUMN IF NOT EXISTS i18n jsonb NOT NULL DEFAULT '{}';
