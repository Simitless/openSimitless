-- B33 SaaS consent: who accepted which platform-terms version, when. One
-- row per (user, version); bumping TERMS_VERSION re-prompts everyone and
-- keeps the old rows as the evidence trail.
CREATE TABLE IF NOT EXISTS terms_acceptances (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  version text NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, version)
);
