-- B38 — handing a guest account's work to a real one, in a link.
--
-- An agent building an app for somebody who has no account has a problem the
-- API alone cannot solve: it can create a guest account (`sign-in/anonymous`),
-- but the session lands in the agent's process, so the app it builds sits
-- somewhere the person cannot open. This table is the hand-over.
--
-- ## What it is NOT
--
-- **Not a sign-in link.** Redeeming does not put anybody into the guest
-- account; it moves what the guest owns onto the account of whoever redeems it,
-- after they have signed in or signed up as themselves. That distinction is the
-- whole security argument: a leaked link costs an app the agent just built —
-- with nothing in it but what the agent put there — rather than a session on
-- somebody's account. A sign-in link travelling through a chat transcript is
-- exactly the artefact not to build.
--
-- The nearest existing thing is `invitations`, and the columns follow it
-- deliberately: a unique token, an expiry, and who redeemed it and when.
--
-- ## Only a guest can be handed over
--
-- Enforced in `modules/guestClaim.ts` rather than here, because it is a fact
-- about `users.is_anonymous` at two moments — minting and redeeming — and a
-- constraint could only see one. A real account minting one of these would be
-- an account-takeover primitive wearing a convenience feature's clothes.
CREATE TABLE IF NOT EXISTS guest_claims (
  id text PRIMARY KEY,
  -- The guest whose workspaces are on offer. Cascade: if the guest is swept,
  -- an unredeemed claim on it means nothing.
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  redeemed_by text REFERENCES users(id) ON DELETE SET NULL,
  redeemed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Redemption looks a claim up by its token and nothing else.
CREATE INDEX IF NOT EXISTS guest_claims_user ON guest_claims (user_id);
