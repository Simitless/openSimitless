-- B22: secondary email addresses per account (legacy multi-email).
-- Login stays on users.email (the primary); a verified secondary can be
-- promoted to primary, swapping the two.
CREATE TABLE IF NOT EXISTS user_emails (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  verified_at timestamptz,
  verify_token text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS user_emails_user_idx ON user_emails(user_id);
