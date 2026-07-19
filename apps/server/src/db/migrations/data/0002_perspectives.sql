-- Perspectives (saved views) and dashboards (legacy data/perspective,
-- data/dash, data/graph). Graph configs live inside dashboard widgets
-- rather than a separate collection (simplification vs legacy; noted in
-- MIGRATION.md).

CREATE TABLE IF NOT EXISTS perspectives (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  app_id uuid NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  type_id uuid NOT NULL REFERENCES types(id) ON DELETE CASCADE,
  name text NOT NULL,
  view_kind text NOT NULL DEFAULT 'table',
  -- { visibleFieldIds?, groupByFieldId?, dateFieldId?, filters?: [{fieldId, op, value}] }
  config jsonb NOT NULL DEFAULT '{}',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS perspectives_type_idx ON perspectives (type_id);

CREATE TABLE IF NOT EXISTS dashboards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  app_id uuid NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  name text NOT NULL,
  -- [{ id, kind: 'stat'|'graph', title, typeId, config: { agg, fieldId, groupByFieldId, graphType } }]
  widgets jsonb NOT NULL DEFAULT '[]',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS dashboards_app_idx ON dashboards (app_id);
