-- M22: per-application SMTP settings (legacy app.smtp/hasSmtp) so records
-- can be emailed on the user's behalf through their own mail server.
ALTER TABLE applications ADD COLUMN IF NOT EXISTS smtp jsonb;
