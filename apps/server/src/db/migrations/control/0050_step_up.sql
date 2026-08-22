-- B57: step-up verification in front of bulk export and backups.
--
-- A session answers "who signed in", once, and then stands for weeks. Bulk
-- export is the gesture where that is not enough: somebody holding a stolen
-- session needs to break nothing else to take a copy of the whole workspace,
-- and the taking looks exactly like a person doing their job. Step-up asks
-- for a fresh proof and lets it stand for a few minutes, so exporting four
-- tables is one prompt rather than four.
--
-- Keyed by the SESSION, not the account: proving it is you on your laptop
-- says nothing about the session opened with your stolen cookie, and a
-- per-account stamp would hand that session the freshness you just earned.
CREATE TABLE IF NOT EXISTS step_up_verifications (
  session_token text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  verified_at timestamptz NOT NULL DEFAULT now()
);

-- Erasing an account takes its proofs with it (the FK above), and this makes
-- the sweep of a user's rows an index scan rather than a table scan.
CREATE INDEX IF NOT EXISTS step_up_verifications_user ON step_up_verifications (user_id);
