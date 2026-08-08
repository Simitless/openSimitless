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

# 2. A database, by whichever route this container offers.
#
#    Docker first, since docker-compose.dev.yml is what a developer's machine
#    uses and matches production's image. But a sandbox that has no Docker very
#    often has Postgres installed natively, and until this hook knew that, every
#    session was told "DB-dependent checks will need Docker" and concluded the
#    e2e suite could only run in CI. That was wrong, and it mattered: the whole
#    end-to-end suite runs here in about eight minutes.
start_native_postgres() {
  command -v pg_lsclusters >/dev/null 2>&1 || return 1
  local line version cluster port status
  line=$(pg_lsclusters --no-header 2>/dev/null | head -1) || return 1
  [ -n "$line" ] || return 1
  read -r version cluster port status _ <<<"$line"

  # The cluster ships on 5432; the repo expects 5433. Moved rather than worked
  # around, so every default connection string in the repo keeps working
  # without an environment variable nobody remembers to set.
  if [ "$port" != "$DB_PORT" ]; then
    local conf="/etc/postgresql/${version}/${cluster}/postgresql.conf"
    [ -w "$conf" ] || return 1
    sed -i "s/^port = .*/port = ${DB_PORT}/" "$conf"
    status="down"
    pg_ctlcluster "$version" "$cluster" stop >/dev/null 2>&1 || true
  fi
  # A container keeps its filesystem across sessions but not its processes, so
  # this is the normal path on a resumed session, not an edge case.
  [ "$status" = "online" ] || pg_ctlcluster "$version" "$cluster" start >/dev/null 2>&1 || return 1

  # Role and databases, created only if missing — a resumed session already has
  # them, with the data from last time.
  local psql="su postgres -c"
  $psql "psql -p ${DB_PORT} -tAc \"SELECT 1 FROM pg_roles WHERE rolname='simitless'\"" 2>/dev/null | grep -q 1 ||
    $psql "psql -p ${DB_PORT} -c \"CREATE ROLE simitless LOGIN SUPERUSER PASSWORD 'simitless'\"" >/dev/null 2>&1 || true
  local db
  for db in simitless_control simitless_data; do
    $psql "psql -p ${DB_PORT} -tAc \"SELECT 1 FROM pg_database WHERE datname='${db}'\"" 2>/dev/null | grep -q 1 ||
      $psql "psql -p ${DB_PORT} -c \"CREATE DATABASE ${db} OWNER simitless\"" >/dev/null 2>&1 || true
  done

  pg_isready -h localhost -p "$DB_PORT" >/dev/null 2>&1
}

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
