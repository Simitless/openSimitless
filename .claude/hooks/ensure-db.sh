#!/bin/bash
# UserPromptSubmit hook — make sure the database is still there.
#
# A cloud container is suspended between turns and restored later. Its
# filesystem comes back; its processes do not, so Postgres is simply not
# running when the next message arrives, and the SessionStart hook does not
# run again because the *session* never ended. What that looks like from
# inside is six unrelated-looking server tests failing with "Failed query",
# or an e2e run in which every spec dies in forty milliseconds — both read as a
# regression, neither is one. Postgres's own log gives it away: "database
# system was not properly shut down; automatic recovery in progress".
#
# So this runs on every prompt and does nothing, silently and in a few
# milliseconds, unless the database is down. Migrations are not re-run: the
# data directory survived, and a restore does not change the schema.
set -uo pipefail

DB_PORT=5433
source "$(dirname "${BASH_SOURCE[0]}")/lib/postgres.sh"

pg_isready -q -h localhost -p "$DB_PORT" && exit 0

# Docker is handled by the container runtime's restart policy, not here.
if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
  exit 0
fi

if start_native_postgres; then
  echo "Postgres was not running (the container was suspended and restored) — started it on :${DB_PORT}."
else
  echo "Postgres is not running on :${DB_PORT} and could not be started; DB-dependent tests will fail."
fi
exit 0
