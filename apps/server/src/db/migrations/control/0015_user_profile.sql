-- Extended user profile (legacy `users.profile.*`): phone, bio, employer,
-- position and other personal fields the platform kept beyond name/email.
-- A JSONB bag keeps it extensible without a migration per field.
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS profile jsonb NOT NULL DEFAULT '{}'::jsonb;
