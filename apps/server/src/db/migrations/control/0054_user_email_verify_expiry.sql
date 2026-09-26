-- L5: a secondary-address verification link now expires.
--
-- It used to be good forever, and a verified secondary can be promoted to
-- primary — which is where password resets go. A link left in an old mailbox
-- was a standing offer to attach that address to the account.
--
-- Links already pending get the same day from when they were issued, so the
-- oldest die now rather than on some later deploy; their owner can resend.
ALTER TABLE user_emails ADD COLUMN IF NOT EXISTS verify_expires_at timestamptz;

UPDATE user_emails
   SET verify_expires_at = created_at + interval '24 hours'
 WHERE verify_token IS NOT NULL
   AND verify_expires_at IS NULL;
