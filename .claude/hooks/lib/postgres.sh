#!/bin/bash
# Shared by session-start.sh and ensure-db.sh: bring up the natively installed
# Postgres on the port the repo expects. Sourced, never executed.
#
# Kept in one place because the two callers must agree on what "the database is
# up" means — the first start of a container and the revival of one that has
# been suspended differ only in how much else needs doing around this.

DB_PORT="${DB_PORT:-5433}"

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
