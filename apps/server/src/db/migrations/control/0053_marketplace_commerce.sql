-- C-S6: facts about the deployment itself that must outlive a process.
--
-- One today — that a commercial module has gated marketplace installs here
-- (key `commerce.installGate`). A server that boots without the module while
-- the marker is set refuses installs instead of handing paid listings out
-- free. Key/value rather than a one-column table because the next flag of
-- this kind should not need a migration of its own.
CREATE TABLE IF NOT EXISTS platform_flags (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- C-S7: which listing an installed app came from, and what that listing cost
-- when it was installed.
--
-- In the control plane rather than on the data-plane `applications` row (or in
-- its `config` bag) for two reasons. `config` travels: it is in every export,
-- template, backup and listing snapshot, so provenance kept there would be
-- copied onto apps that were never installed and stripped from ones that were
-- by an ordinary import. And the data plane can belong to the customer — a
-- BYO database is theirs to edit — while "this copy was sold, not given" is
-- the platform's fact to keep. No foreign key to the listing: provenance must
-- survive the listing being unpublished.
CREATE TABLE IF NOT EXISTS marketplace_installs (
  workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  app_id text NOT NULL,
  listing_id text NOT NULL,
  -- The commerce lookup's answer at install time, unchanged: {amount,
  -- currency}, NULL for free, or the string "unknown" when it failed.
  price_at_install jsonb,
  installed_by text REFERENCES users(id) ON DELETE SET NULL,
  installed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, app_id)
);
CREATE INDEX IF NOT EXISTS marketplace_installs_listing ON marketplace_installs (listing_id);
