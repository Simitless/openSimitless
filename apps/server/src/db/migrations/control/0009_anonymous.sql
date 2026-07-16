-- M31: anonymous guest accounts (Better Auth anonymous plugin).
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_anonymous boolean;
