-- Workflow engine (legacy workflows/): triggers fire actions.
-- Trigger kinds: manual | entryCreated | entryUpdated (scoped to a type).
-- Action kinds: createEntry | updateEntry | webhook.
CREATE TABLE IF NOT EXISTS workflows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  app_id uuid NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  name text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  -- { kind: 'manual'|'entryCreated'|'entryUpdated', typeId? }
  trigger jsonb NOT NULL DEFAULT '{"kind":"manual"}',
  -- [{ kind: 'createEntry'|'updateEntry'|'webhook', config: {...} }]
  actions jsonb NOT NULL DEFAULT '[]',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS workflows_app_idx ON workflows (app_id);
