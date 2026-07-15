-- M27: per-app custom CSS (legacy updateAppCss / whitelabel styling).
ALTER TABLE applications ADD COLUMN IF NOT EXISTS custom_css text;
