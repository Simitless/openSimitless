-- B56: passkeys (WebAuthn) for maker accounts.
--
-- Several rows per account is the point, not an edge case: a laptop, a phone
-- and a hardware key are three credentials, and an account with one passkey
-- and no password is one lost device away from being locked out. The account
-- page says so, and nothing here stops a person enrolling more.
--
-- Nothing in this table is a secret in the way a TOTP seed is — the private
-- half never leaves the authenticator, and `public_key` is public by design.
-- What the rows are worth protecting for is integrity: changing one would let
-- somebody else's authenticator sign in as this account.
CREATE TABLE IF NOT EXISTS passkeys (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text,
  public_key text NOT NULL,
  credential_id text NOT NULL,
  -- The authenticator's signature counter. A counter that goes backwards is
  -- the documented signal of a cloned authenticator, which is the reason it
  -- is stored rather than merely received and discarded.
  counter integer NOT NULL,
  device_type text NOT NULL,
  -- Whether the credential is synced to the owner's cloud keychain. It
  -- decides whether losing the device loses the key, so the list shows it.
  backed_up boolean NOT NULL,
  transports text,
  -- The authenticator MODEL, never the device or the person: privacy-first
  -- platforms report all zeroes, so this is a display hint and not an id.
  aaguid text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS passkeys_user ON passkeys (user_id);
-- Sign-in arrives with a credential id and no session, so this is the lookup
-- on the hot path of every passkey sign-in.
CREATE INDEX IF NOT EXISTS passkeys_credential ON passkeys (credential_id);
