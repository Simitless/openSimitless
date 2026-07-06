-- Data plane: applications, user-defined schemas ("types"), entries.
-- This migration runs against the default shared data database and against
-- every dedicated per-workspace database registered in workspace_databases.

CREATE TABLE IF NOT EXISTS applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  slug text NOT NULL,
  name text NOT NULL,
  icon jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, slug)
);
CREATE INDEX IF NOT EXISTS applications_workspace_idx ON applications (workspace_id);

-- A node in a user-defined schema tree. kind = 'object' is a container;
-- any other kind must be a field type registered in the plugin registry.
CREATE TABLE IF NOT EXISTS types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  app_id uuid NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES types(id) ON DELETE CASCADE,
  kind text NOT NULL,
  name text NOT NULL,
  config jsonb NOT NULL DEFAULT '{}',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS types_app_idx ON types (app_id, parent_id);

-- One row per user data record. User field values live in `data`, keyed by
-- field (type) id. Hash-partitioned by workspace so indexes and vacuum stay
-- per-partition-sized as the platform grows. The generated `search` column
-- gives uniform full-text search across all user schemas.
CREATE TABLE IF NOT EXISTS entries (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  app_id uuid NOT NULL,
  type_id uuid NOT NULL,
  data jsonb NOT NULL DEFAULT '{}',
  search tsvector GENERATED ALWAYS AS (jsonb_to_tsvector('simple', data, '["string"]')) STORED,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, id)
) PARTITION BY HASH (workspace_id);

DO $$
BEGIN
  FOR i IN 0..15 LOOP
    EXECUTE format(
      'CREATE TABLE IF NOT EXISTS entries_p%s PARTITION OF entries FOR VALUES WITH (MODULUS 16, REMAINDER %s)',
      i, i
    );
  END LOOP;
END $$;

CREATE INDEX IF NOT EXISTS entries_scope_idx ON entries (workspace_id, app_id, type_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS entries_data_idx ON entries USING gin (data jsonb_path_ops);
CREATE INDEX IF NOT EXISTS entries_search_idx ON entries USING gin (search);
