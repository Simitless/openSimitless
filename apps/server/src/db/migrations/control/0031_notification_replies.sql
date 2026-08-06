-- B32 notification replies: a notification can now come *from* a person, and
-- be answered.
--
-- `from_user_id` is what makes a notification repliable at all — a quota alert
-- or a workflow failure has no author to write back to, and must not sprout a
-- reply box. `reply_to_id` threads the answer onto what it answers, so both
-- sides can see which line is being talked about.
--
-- Both are nullable and nothing is backfilled: existing notifications stay
-- exactly what they were, system messages with no correspondent.
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS from_user_id text
  REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS reply_to_id text
  REFERENCES notifications(id) ON DELETE SET NULL;

-- The page filters "unread first, newest first" per user on every load.
CREATE INDEX IF NOT EXISTS notifications_user_created_idx
  ON notifications (user_id, created_at DESC);
