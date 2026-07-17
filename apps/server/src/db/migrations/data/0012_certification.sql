-- M41: app locking & certification.
-- lock_state: {level: "schema"|"full", digest, lockedBy, lockedAt,
-- platformVersion, sha} — the attestation recorded at lock time.
ALTER TABLE applications ADD COLUMN IF NOT EXISTS lock_state jsonb;
-- Tamper-evident history: each row chains sha256(prev || row) per workspace.
ALTER TABLE entries_history ADD COLUMN IF NOT EXISTS chain_hash text;
