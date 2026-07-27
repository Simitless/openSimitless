-- M49 P2: periodic re-verification of custom domains.
--
-- A domain verified once stayed verified forever. If the owner lets the name
-- lapse and someone else registers it, the platform keeps serving that app on
-- a hostname the new registrant controls — and the on-demand-TLS `ask`
-- endpoint keeps authorising certificates for it. These columns let the sweep
-- notice a challenge that stopped resolving and expire the domain.

ALTER TABLE custom_domains
  ADD COLUMN IF NOT EXISTS last_checked_at timestamptz,
  ADD COLUMN IF NOT EXISTS verification_failed_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_check_error text;

-- The sweep reads verified domains oldest-check-first.
CREATE INDEX IF NOT EXISTS custom_domains_recheck_idx
  ON custom_domains (last_checked_at)
  WHERE verified_at IS NOT NULL;
