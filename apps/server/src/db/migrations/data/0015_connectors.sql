-- M39: external data connectors. A connector pulls rows from an external
-- source (HTTP JSON, CSV URL, …) into a type. config holds the source setup
-- (url, arrayPath) interpreted by the ConnectorPlugin of the given kind.
CREATE TABLE IF NOT EXISTS connectors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  app_id uuid NOT NULL,
  type_id uuid NOT NULL,
  kind text NOT NULL,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_sync_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS connectors_type_idx ON connectors (workspace_id, app_id, type_id);
