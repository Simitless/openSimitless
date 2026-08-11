-- B42 — runtime plugin loading, the workspace-side install record.
--
-- One row per (workspace, plugin): which manifest an admin installed, from
-- where, and the validated snapshot of it. The snapshot is the load-bearing
-- column — members' browsers render the views it names, so what was reviewed
-- at install time is what runs, and a plugin author editing their hosted
-- manifest changes nothing until somebody reinstalls.
--
-- The server never fetches the manifest URL and never executes anything from
-- this table; it stores shape-validated data (`externalPluginManifestSchema`)
-- and hands it back to browsers, where the plugin's pages run inside a
-- sandboxed iframe. That is the whole sandbox policy: third-party code runs
-- only where a sandbox actually exists. The server's own plugin registry
-- stays build-time.
CREATE TABLE IF NOT EXISTS workspace_plugins (
  id text PRIMARY KEY,
  workspace_id text NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name text NOT NULL,
  url text NOT NULL,
  manifest jsonb NOT NULL,
  created_by text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- One install per manifest name per workspace: reinstalling is an explicit
-- replace, never a silent duplicate offering the same kinds twice.
CREATE UNIQUE INDEX IF NOT EXISTS workspace_plugins_ws_name
  ON workspace_plugins (workspace_id, name);
