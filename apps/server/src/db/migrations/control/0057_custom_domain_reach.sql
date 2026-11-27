-- B128 — whether a custom domain actually reaches this deployment.
--
-- `verified_at` answers "is this name theirs": a TXT record proves it. It
-- says nothing about where the name points. A domain could sit at "verified"
-- for ever while opening nothing, or somebody else's site, and the settings
-- screen had no way to tell the two apart.
--
-- Two columns for the second question, and no more: when the name itself was
-- last asked, and why it did not answer as this deployment (NULL when it
-- did). Kept apart from `last_checked_at` / `last_check_error`, which are the
-- ownership check's and decide whether the domain stays trusted. Nothing
-- here ever does: a name that is theirs and not yet pointed is a job half
-- done, not a claim to withdraw.
--
-- Existing rows start as "never asked" and are filled by the next daily
-- re-check.
ALTER TABLE custom_domains ADD COLUMN reach_checked_at timestamptz;
ALTER TABLE custom_domains ADD COLUMN reach_error text;
