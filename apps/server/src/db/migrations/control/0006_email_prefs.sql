-- M23: per-user email delivery preferences + preferred language for emails.
ALTER TABLE users ADD COLUMN IF NOT EXISTS locale text NOT NULL DEFAULT 'en';
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_prefs jsonb NOT NULL DEFAULT '{}';
