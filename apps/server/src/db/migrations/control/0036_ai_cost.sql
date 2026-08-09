-- R3 — what an AI call cost, in money.
--
-- `ai_usage` counted tokens, which is not a unit of cost: between a small
-- model and a frontier one the same token differs by more than an order of
-- magnitude in price, and output tokens cost several times input tokens. A
-- budget in tokens therefore bounds the wrong thing for every workspace that
-- is not on the exact model the operator had in mind.
--
-- Micro-cents (1¢ = 1000 µ¢), integer: money in floats accumulates error and
-- this column is summed over every call a workspace ever makes, and a unit
-- coarser than this rounds a small completion to zero.
--
-- Priced at the time of the call and stored, not derived on read. Provider
-- rate cards change; re-pricing last quarter's calls at today's rates would
-- report something nobody was ever charged.
ALTER TABLE ai_usage ADD COLUMN IF NOT EXISTS cost_microcents integer NOT NULL DEFAULT 0;

-- Whose key paid for it. NULL on rows written before this migration, which is
-- honest: those calls happened when the only possibility was the workspace's
-- own key, but nothing recorded it, and backfilling a value nothing observed
-- would turn an assumption into data.
ALTER TABLE ai_usage ADD COLUMN IF NOT EXISTS billed_to text;

-- The daily-spend guard reads (workspace, at) on every AI call, before the
-- provider request. Without this it is a sequential scan over every call the
-- platform has ever made, on the latency path of the feature itself.
CREATE INDEX IF NOT EXISTS ai_usage_workspace_at_idx ON ai_usage (workspace_id, at DESC);
