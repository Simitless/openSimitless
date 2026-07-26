-- B24 notification depth (legacy statuses critical/info/success):
-- severity drives styling and the email-delivery policy.
ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS severity text NOT NULL DEFAULT 'info';
