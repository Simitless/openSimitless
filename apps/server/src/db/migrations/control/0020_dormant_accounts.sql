-- B23 P2: dormant-account cycle (legacy usersAutoDeletion: mark, warn by
-- email, delete after a grace period). `undeletable` is the operator's
-- protection flag; `dormant_notified_at` records the warning email.
ALTER TABLE users ADD COLUMN IF NOT EXISTS dormant_notified_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS undeletable boolean NOT NULL DEFAULT false;
