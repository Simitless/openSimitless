-- B58: the browsers an account has signed in from before.
--
-- The threat is a stolen PASSWORD, not a stolen session: an intruder who has
-- it signs in normally, from their own machine, and nothing about the request
-- is invalid. The account owner is the only person who can tell it was not
-- them, and only if somebody tells them it happened.
--
-- `device_id` is the value of a long-lived signed cookie and is the only thing
-- that decides recognition. A user-agent string is not identity — it is
-- copyable, and it changes on every browser update — so it is kept for the
-- label and never for the decision. Clearing cookies therefore looks like a
-- new device, and the email says so rather than pretending otherwise.
CREATE TABLE IF NOT EXISTS known_devices (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_id text NOT NULL,
  label text NOT NULL,
  user_agent text,
  -- A /24 (or IPv6 /48), not the address: an IP is personal data, and the
  -- question a risk signal asks is "a different network?", which the coarse
  -- form answers without keeping a history of where somebody has been.
  network text,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  -- One row per (account, device): the same browser signing in again is an
  -- update, and a device id is only ever meaningful inside one account.
  CONSTRAINT known_devices_user_device UNIQUE (user_id, device_id)
);

CREATE INDEX IF NOT EXISTS known_devices_user ON known_devices (user_id);
