-- The control-plane database (simitless_control) is created by the image
-- via POSTGRES_DB. This creates the default shared data-plane database.
-- Additional per-workspace databases are provisioned later through the
-- workspace_databases routing table.
CREATE DATABASE simitless_data OWNER simitless;
