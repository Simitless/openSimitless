-- Better Auth 1.7 keys an identity by (issuer, account_id).
--
-- Until 1.6 an account was found by (provider_id, account_id). 1.7 adds an
-- `issuer` and looks up by that instead, so every existing row needs one or
-- the next sign-in cannot find the account it belongs to. The upgrade came
-- with B56: `@better-auth/passkey` never shipped a 1.6-compatible release.
--
-- The values are Better Auth's own. A provider that publishes a real OIDC
-- issuer contributes it verbatim; everything else gets the synthetic
-- `local:` namespace, which exists so a provider id can never collide with
-- an internal authentication method.
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS issuer text;

UPDATE accounts
SET issuer = CASE
  -- Email/password. `createLocalAccountIssuer("credential")`.
  WHEN provider_id = 'credential' THEN 'local:credential'
  -- Google declares a real issuer, and 1.7 stores it, so a backfilled row has
  -- to say the same thing or the account would be found by nothing.
  WHEN provider_id = 'google' THEN 'https://accounts.google.com'
  -- `createOAuthAccountIssuer(providerId)` for the rest. Our provider ids are
  -- lowercase ASCII, so the URL-encoding Better Auth applies is a no-op here.
  ELSE 'local:oauth:' || provider_id
END
WHERE issuer IS NULL;

-- One case this cannot get right, and it is worth stating rather than hiding:
-- a deployment using the generic OIDC provider (B6) stored no issuer before
-- now, and 1.7 will key those identities by the IdP's DISCOVERED issuer URL,
-- which no row here records. Such an account relinks on its owner's next
-- sign-in — Better Auth falls back to the verified email and the provider is
-- trusted — leaving one superseded row behind. Nobody is locked out, and no
-- deployment without OIDC configured is affected at all.
ALTER TABLE accounts ALTER COLUMN issuer SET NOT NULL;

-- The 1.7 lookup, on the hot path of every sign-in that is not a fresh one.
CREATE INDEX IF NOT EXISTS accounts_issuer_account ON accounts (issuer, account_id);
