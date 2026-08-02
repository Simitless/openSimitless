-- M57 P2: per-wizard start/cancel restriction, mirroring applications'
-- restricted_to (0010_open_apps.sql). NULL = every member with the
-- workspace-wide wizard.start/wizard.cancel capability; an array of user ids
-- narrows that to just them (+ admins).
ALTER TABLE wizards ADD COLUMN IF NOT EXISTS restricted_to jsonb;
