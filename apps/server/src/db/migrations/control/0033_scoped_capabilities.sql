-- M56 P2: capability grants narrowed to one app or one table.
--
-- Legacy had per-type rights panels; this is that, expressed in the additive
-- model M56 P1 established. The column holds
-- `{ "app:<id>": ["schema.edit"], "type:<id>": ["data.delete"] }` — a grant
-- that applies only inside its scope. Empty by default, so every existing
-- role keeps behaving exactly as it did.

ALTER TABLE custom_roles
  ADD COLUMN IF NOT EXISTS scoped_capabilities jsonb NOT NULL DEFAULT '{}'::jsonb;
