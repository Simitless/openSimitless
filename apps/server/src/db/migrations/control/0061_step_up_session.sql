-- B149 — a step-up proof ends with the session it is about.
--
-- `step_up_verifications` holds one row per session: that this session
-- proved itself, and when (B57). It was keyed by the session's token and
-- tied to nothing but the account, so the row stayed when the session went.
-- Signing out, a session expiring, one being revoked, a hand-over replacing
-- one (B143): each deletes the row in `sessions` and each left this one
-- behind. Only erasing the whole account removed it.
--
-- Nothing could be done with a leftover row: it is asked for by the token
-- of a live session, and a token is not issued twice. But it is a session
-- token with a time against it, kept for no reason, and the table grew by a
-- row for every session that had ever proved itself.
--
-- A foreign key, and not code that remembers to delete: sessions are ended
-- in at least five places, two of them inside the auth library, and the
-- sixth would be the one that forgot.
--
-- Rows whose session is already gone are removed first. Without that the
-- constraint could not be added to a database that has been in use.
DELETE FROM step_up_verifications AS proof
WHERE NOT EXISTS (SELECT 1 FROM sessions WHERE sessions.token = proof.session_token);

ALTER TABLE step_up_verifications
  ADD CONSTRAINT step_up_verifications_session_token_fkey
  FOREIGN KEY (session_token) REFERENCES sessions(token) ON DELETE CASCADE;
