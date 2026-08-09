-- M37 phase 0 — the corpus that has to start accumulating before any of the
-- learning system can be evaluated.
--
-- The roadmap's sequencing constraint is that you cannot evaluate a model
-- without a held-out set of *real* apps, and you cannot get real apps without
-- users. So phase 0 is the only phase buildable now, and every day it is not
-- collecting is a day of corpus that does not exist.
--
-- ## What is in here
--
-- Schema-level signals only: which field kinds a table already had, what the
-- assistant suggested, and whether a person took it. That is the training
-- signal for "what field comes next" and for whether the LLM's suggestions are
-- worth anything — the two questions phase 1 exists to answer.
--
-- ## What is NOT in here, structurally rather than by policy
--
-- No record data. No config *values* — only which config keys were set, since
-- a default value or a filter can quote a real customer's name. No ids. No
-- user id. The canonicalisation in `modules/ai/canonical.ts` is what enforces
-- this on the way in, and its tests are where that promise is asserted.
--
-- ## `corpus_key`, and the word "anonymous"
--
-- Rows carry an HMAC of the workspace id, not the id. That makes them
-- **pseudonymous**, not anonymous, and calling it anonymous would be a lie: an
-- operator holding the secret can recompute the key for a given workspace.
-- That is deliberate rather than sloppy — a deletion request has to be
-- serviceable, and it cannot be if the link is genuinely one-way. What the
-- hash does buy is that the table on its own says nothing about who anybody
-- is, and that a corpus export carries no workspace identifiers at all.
--
-- Rotating CREDENTIALS_SECRET changes every key, which unlinks the history
-- rather than corrupting it: old rows stay valid as structure and stop being
-- attributable. For a corpus that is an acceptable — arguably good — outcome,
-- but it does mean a deletion request cannot reach rows written before a
-- rotation. Say so if anybody asks.
--
-- ## Two gates, both required
--
-- SCHEMA_TELEMETRY (deployment, default off) AND
-- workspaces.settings.schemaTelemetry (per workspace, default off). Nothing is
-- ever recorded unless an operator turned collection on *and* that workspace
-- said yes. A self-hosted deployment collects nothing by default and has
-- nowhere to send it if it did — this table is local, and there is no call
-- home anywhere in the platform.
CREATE TABLE IF NOT EXISTS schema_events (
  id text PRIMARY KEY,
  -- HMAC of the workspace id. Pseudonymous; see above.
  corpus_key text NOT NULL,
  at timestamptz NOT NULL DEFAULT now(),
  -- Which assistant produced this: suggest-fields, generate-app, formula…
  feature text NOT NULL,
  -- shown | accepted | edited | rejected
  outcome text NOT NULL,
  -- What was proposed, schema-level: {kind, name} and nothing else.
  suggestion jsonb,
  -- What the person ended up with, when they changed it.
  final jsonb,
  -- The canonical context the suggestion was made in: table name, kinds so far.
  context jsonb,
  -- For generate-app: the fingerprint of the structure produced, so "how many
  -- distinct structures has the corpus seen" is answerable.
  structure_hash text
);

-- The export reads by time, and the retention prune deletes by it.
CREATE INDEX IF NOT EXISTS schema_events_at_idx ON schema_events (at);
-- A deletion request arrives as a workspace, which becomes one corpus key.
CREATE INDEX IF NOT EXISTS schema_events_corpus_idx ON schema_events (corpus_key);
