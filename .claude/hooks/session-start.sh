#!/bin/bash
# SessionStart hook — prepare the workspace so tests, linters, migrations and
# DB-dependent verification work in Claude Code on the web sessions.
set -euo pipefail

cd "${CLAUDE_PROJECT_DIR:-.}"

# 1. Workspace dependencies (install, not frozen-ci, so the container cache is
#    reused across sessions and a lockfile drift doesn't hard-fail startup).
corepack enable >/dev/null 2>&1 || true
pnpm install

# The port `.env` expects, and therefore the one every default connection
# string in the repo points at (including the test suites' own fallbacks).
DB_PORT=5433

source "$(dirname "${BASH_SOURCE[0]}")/lib/postgres.sh"

# 2. A database, by whichever route this container offers.
#
#    Docker first, since docker-compose.dev.yml is what a developer's machine
#    uses and matches production's image. But a sandbox that has no Docker very
#    often has Postgres installed natively, and until this hook knew that, every
#    session was told "DB-dependent checks will need Docker" and concluded the
#    e2e suite could only run in CI. That was wrong, and it mattered: the whole
#    end-to-end suite runs here in about eight minutes.
if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
  echo "Starting Postgres dev container (docker-compose.dev.yml)…"
  pnpm db:up
  echo "Applying migrations (control + data planes)…"
  pnpm db:migrate
elif start_native_postgres; then
  echo "Docker unavailable — using the natively installed Postgres on :${DB_PORT}."
  echo "Applying migrations (control + data planes)…"
  pnpm db:migrate
  echo "DB-dependent checks work here, including the full e2e suite — see README §Tests."
else
  echo "No database available (no Docker, no local Postgres cluster). Unit tests"
  echo "run without one; anything DB-dependent, including e2e, will be skipped."
fi
