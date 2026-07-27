-- M57 guided wizards: human-guided ordered form steps (the actual legacy
-- workflow feature) + their per-execution run journal.
CREATE TABLE IF NOT EXISTS wizards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  app_id uuid NOT NULL,
  name text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  welcome_text text,
  exit_text text,
  steps jsonb NOT NULL DEFAULT '[]',
  created_by uuid,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wizards_app_idx ON wizards (workspace_id, app_id);

CREATE TABLE IF NOT EXISTS wizard_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  app_id uuid NOT NULL,
  wizard_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'active',
  current_step integer NOT NULL DEFAULT 0,
  exec_order jsonb NOT NULL DEFAULT '[]',
  started_by uuid,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
CREATE INDEX IF NOT EXISTS wizard_runs_wizard_idx ON wizard_runs (workspace_id, wizard_id);
