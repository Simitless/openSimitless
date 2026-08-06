-- B32 /invitations: an invitation can now be turned down, not only ignored.
--
-- Declining is deliberately a state on the invitation rather than a delete: the
-- row is the evidence that someone was invited, and an admin re-inviting the
-- same address wants to reuse it (which clears these columns again) rather than
-- accumulate duplicates. `declined_by` is recorded because a workspace can
-- invite an address that several people can read.
ALTER TABLE invitations ADD COLUMN IF NOT EXISTS declined_at timestamptz;
ALTER TABLE invitations ADD COLUMN IF NOT EXISTS declined_by text
  REFERENCES users(id) ON DELETE SET NULL;
