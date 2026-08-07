-- A whole workspace's files, orphaned in one row.
--
-- Purging a workspace orphans every file it ever held, and both storage
-- drivers keep them under one `<workspaceId>/` prefix — so the marking is one
-- row rather than one per file. That matters because the marking happens
-- *while* the rows naming those files are being dropped: enumerating them
-- would mean reading what is about to cease to exist.
ALTER TABLE orphan_objects
  ADD COLUMN IF NOT EXISTS is_prefix boolean NOT NULL DEFAULT false;
