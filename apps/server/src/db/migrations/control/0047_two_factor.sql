-- B55: a second factor for maker accounts (TOTP + recovery codes).
--
-- The flag lives on the account rather than being inferred from the presence
-- of a two_factors row, because enrolling and ARMING are different moments:
-- somebody scanning a QR code has a row before they have proved they can
-- produce a code from it, and a row alone must never start challenging them.
-- That is how a person locks themselves out with a half-finished setup.
ALTER TABLE users ADD COLUMN IF NOT EXISTS two_factor_enabled boolean NOT NULL DEFAULT false;

-- One row per enrolled account. `secret` is the TOTP seed and `backup_codes`
-- are hashed one-time recovery codes — both are credentials, neither is ever
-- returned by a read. CASCADE with the account: an erased user must not leave
-- a working second factor behind.
--
-- `verified` is the arming flag described above; `failed_verification_count`
-- and `locked_until` are the per-account failure budget (ten consecutive
-- failures, fifteen minutes, NIST SP 800-63B section 5.2.2) that makes a stolen
-- password plus a code guesser useless. The budget is deliberately per
-- account and not per challenge: otherwise an attacker buys ten more guesses
-- for the price of one more sign-in.
CREATE TABLE IF NOT EXISTS two_factors (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  secret text NOT NULL,
  backup_codes text NOT NULL,
  verified boolean NOT NULL DEFAULT false,
  failed_verification_count integer NOT NULL DEFAULT 0,
  locked_until timestamptz
);

CREATE INDEX IF NOT EXISTS two_factors_user ON two_factors (user_id);
