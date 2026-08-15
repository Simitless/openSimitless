-- M58 P2: a portal end-user's content-language preference, per grant.
--
-- On the grant rather than the account, because content languages are
-- declared per app — the same person can read one portal in French and
-- another in Welsh. Null means the app's default language.
ALTER TABLE app_grants ADD COLUMN IF NOT EXISTS lang text;
