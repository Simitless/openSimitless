#!/bin/bash
# SessionStart hook — prepare the workspace so tests, linters, migrations and
# DB-dependent verification work in Claude Code on the web sessions.
set -euo pipefail

cd "${CLAUDE_PROJECT_DIR:-.}"

# 1. Workspace dependencies (install, not frozen-ci, so the container cache is
#    reused across sessions and a lockfile drift doesn't hard-fail startup).
corepack enable >/dev/null 2>&1 || true
pnpm install

# 2. Postgres dev container + migrations, so integration/live verification and
#    anything touching the database works out of the box. Best-effort: if Docker
#    is unavailable the unit suite still runs (it needs no database), so we log
#    and continue rather than fail the whole session.
if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
  echo "Starting Postgres dev container (docker-compose.dev.yml)…"
  pnpm db:up
  echo "Applying migrations (control + data planes)…"
  pnpm db:migrate
else
  echo "Docker unavailable — skipping DB container startup. Unit tests run without it; DB-dependent checks will need Docker."
fi
