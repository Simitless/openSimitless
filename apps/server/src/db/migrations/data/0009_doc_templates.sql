-- M25: document templates (legacy transformmodels/renderModel) — user-authored
-- HTML rendered per record: invoices, labels, letters.
CREATE TABLE IF NOT EXISTS doc_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  app_id uuid NOT NULL,
  type_id uuid NOT NULL,
  name text NOT NULL,
  body text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS doc_templates_app_idx ON doc_templates (workspace_id, app_id);
