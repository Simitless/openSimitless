-- B6 P3 — SAML assertion replay protection.
--
-- A signed assertion is a bearer credential: anybody who captures one can
-- replay it and be signed in as its subject until it expires. The signature
-- proves the IdP said it, not that it is being said for the first time, so
-- the SP has to remember. This table is that memory, and the primary key IS
-- the check — a second POST of the same assertion loses the insert race and
-- is refused, whichever instance handles it.
--
-- Rows are swept once their assertion's own NotOnOrAfter has passed: after
-- that the assertion is refused on its conditions anyway, so keeping the id
-- would only grow the table.
CREATE TABLE IF NOT EXISTS saml_assertions (
  id text PRIMARY KEY,
  expires_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS saml_assertions_expires_at_idx ON saml_assertions (expires_at);
