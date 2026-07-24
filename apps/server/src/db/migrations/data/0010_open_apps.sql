-- M26: public/open apps (legacy setOpenPassphrase/guests) and per-app access
-- restriction (legacy role groups, simplified to an allow-list).
ALTER TABLE applications ADD COLUMN IF NOT EXISTS open boolean NOT NULL DEFAULT false;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS open_passphrase text;
ALTER TABLE applications ADD COLUMN IF NOT EXISTS open_submit boolean NOT NULL DEFAULT false;
-- NULL = every workspace member; array of user ids = only they (+ admins).
ALTER TABLE applications ADD COLUMN IF NOT EXISTS restricted_to jsonb;
