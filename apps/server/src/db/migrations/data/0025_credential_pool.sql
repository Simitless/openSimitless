-- Multi-key credentials with rate limits: extra encrypted keys for the same
-- service, and a per-key usage allowance the enrichment pool respects.
ALTER TABLE credentials
  ADD COLUMN IF NOT EXISTS extra_ciphertexts jsonb NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS rate_limit jsonb;
