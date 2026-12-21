#!/bin/sh
# Bring up a self-hosted Simitless with one command.
#
#   ./scripts/self-host.sh                      # http://localhost, secrets generated
#   ./scripts/self-host.sh --domain apps.acme.com --admin you@acme.com
#   ./scripts/self-host.sh --no-start           # write .env and stop there
#
# What this is for: the first five minutes. `docker-compose.prod.yml` has been
# runnable for months, and it asks for a POSTGRES_PASSWORD, a
# BETTER_AUTH_SECRET and a DOMAIN before it will start — three values a person
# evaluating the platform has to invent, in a file they have not read yet,
# before they have seen anything work. This writes them.
#
# POSIX sh on purpose (no bash, no node, no pnpm): a self-hoster's first
# command should need Docker and nothing else.
set -eu

COMPOSE_FILE=docker-compose.prod.yml
ENV_FILE=.env
DOMAIN_ARG=""
ADMIN_ARG=""
START=yes

while [ $# -gt 0 ]; do
  case "$1" in
    --domain) DOMAIN_ARG="${2:?--domain needs a value}"; shift 2 ;;
    --admin) ADMIN_ARG="${2:?--admin needs a value}"; shift 2 ;;
    --no-start) START=no; shift ;;
    --env-file) ENV_FILE="${2:?--env-file needs a value}"; shift 2 ;;
    -h|--help) sed -n '2,7p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "unknown option: $1" >&2; exit 2 ;;
  esac
done

# Repo root, so the script works from anywhere.
cd "$(dirname "$0")/.."

need() {
  command -v "$1" >/dev/null 2>&1 || { echo "self-host: $1 is required but not installed" >&2; exit 1; }
}

# A secret nobody chose. Better Auth warns below 32 characters and refuses to
# be reassured by a memorable one, which is the right instinct.
secret() {
  if command -v openssl >/dev/null 2>&1; then
    # 48 raw bytes is 64 base64 characters; stripping the three awkward ones
    # still leaves more than 48, so the cut always has something to cut.
    openssl rand -base64 48 | tr -d '\n/+=' | cut -c1-48
  else
    LC_ALL=C tr -dc 'A-Za-z0-9' < /dev/urandom | dd bs=48 count=1 2>/dev/null
  fi
}

# Is KEY already set to something in the env file? An empty value counts as
# absent — `KEY=` in a half-finished file is a question nobody answered.
has_value() {
  [ -f "$ENV_FILE" ] && grep -qE "^$1=.+" "$ENV_FILE"
}

# Append KEY=VALUE unless the key already carries one.
#
# Never overwriting is the whole safety property here, and it is not a style
# choice: POSTGRES_PASSWORD is baked into the database volume at first boot, so
# regenerating it on a second run gives a stack that cannot authenticate
# against its own data, and rotating BETTER_AUTH_SECRET signs everybody out
# and invalidates every pending verification link. Re-running this script must
# be boring.
ensure() {
  key="$1"; value="$2"
  if has_value "$key"; then
    echo "  $key — already set, left alone"
    return
  fi
  # Drop an empty placeholder line so the file does not end up with both.
  if [ -f "$ENV_FILE" ] && grep -qE "^$key=$" "$ENV_FILE"; then
    grep -vE "^$key=$" "$ENV_FILE" > "$ENV_FILE.tmp" && mv "$ENV_FILE.tmp" "$ENV_FILE"
  fi
  printf '%s=%s\n' "$key" "$value" >> "$ENV_FILE"
  echo "  $key — written"
}

# Replace KEY's value, or add it. Only for the settings a person passed on the
# command line this run: moving a deployment from localhost to a real domain is
# a thing people do, and `--domain` quietly doing nothing on the second run is
# the kind of no-op that gets diagnosed as a TLS problem. The secrets never go
# through here — see `ensure`.
set_value() {
  key="$1"; value="$2"
  if [ -f "$ENV_FILE" ] && grep -qE "^$key=" "$ENV_FILE"; then
    grep -vE "^$key=" "$ENV_FILE" > "$ENV_FILE.tmp" && mv "$ENV_FILE.tmp" "$ENV_FILE"
  fi
  printf '%s=%s\n' "$key" "$value" >> "$ENV_FILE"
  echo "  $key — set to $value"
}

need docker
docker compose version >/dev/null 2>&1 || {
  echo "self-host: 'docker compose' is required (Compose v2)." >&2
  exit 1
}
# The CLI answering is not the daemon answering — `docker compose version`
# succeeds with Docker Desktop closed, and the failure then arrives much later
# as a wall of build output. Ask now, while the answer is one sentence.
docker info >/dev/null 2>&1 || {
  echo "self-host: Docker is installed but its daemon is not reachable — start Docker and try again." >&2
  exit 1
}

DOMAIN="${DOMAIN_ARG:-localhost}"
if [ -z "$ADMIN_ARG" ] && [ -t 0 ] && ! has_value ADMIN_EMAILS; then
  printf 'Administrator email (blank for none): '
  read -r ADMIN_ARG || ADMIN_ARG=""
fi

# The absolute path, because the script `cd`s to its own repo root: run from
# somewhere else and "settings in .env" names a file the operator is not
# looking at.
[ -f "$ENV_FILE" ] || { : > "$ENV_FILE"; echo "self-host: created $(pwd)/$ENV_FILE"; }
echo "self-host: settings in $(pwd)/$ENV_FILE"
if [ -n "$DOMAIN_ARG" ]; then set_value DOMAIN "$DOMAIN"; else ensure DOMAIN "$DOMAIN"; fi
ensure POSTGRES_PASSWORD "$(secret)"
ensure BETTER_AUTH_SECRET "$(secret)"
[ -n "$ADMIN_ARG" ] && set_value ADMIN_EMAILS "$ADMIN_ARG"

# `set_value` may have rewritten DOMAIN; the health check below and the
# compose file must agree on which one, so read it back rather than trusting
# the argument. A DOMAIN already in the file and no flag is the common case.
DOMAIN=$(grep -E '^DOMAIN=' "$ENV_FILE" | head -1 | cut -d= -f2-)

# `.env` now holds two secrets. It is in .gitignore already; this is about the
# other half — a world-readable file on a shared host.
chmod 600 "$ENV_FILE" 2>/dev/null || true

# What leaves this machine, and how to stop each one.
#
# B74. Printed here rather than buried in docs/OPERATIONS.md because this is
# the one moment somebody is certainly reading: the person who just chose to
# run this on their own hardware is exactly the person who would want to know,
# and "it was in the documentation" is not how they should find out.
#
# The list is short on purpose, and everything on it is off, local, or theirs
# already — except the two that are on by default, which are named first.
outgoing_notice() {
  cat <<'NOTICE'

self-host: what leaves this machine
  Two things reach the public internet unless you say otherwise:
    - Map tiles, from OpenStreetMap, when somebody opens a screen with a map.
      That host learns roughly where they looked, and from which address.
        MAP_TILE_URL=https://your-tile-server/{z}/{x}/{y}.png
    - Address search, to OpenStreetMap's Nominatim, sending the address a
      member typed, in full.
        GEOCODER_URL=https://your-nominatim/search?format=json&q={q}
        GEOCODER_URL=            # empty turns address search off entirely

  Everything else is off until you configure it, and then it goes where you
  chose: email (SMTP_URL), AI (AI_PROVIDER and a key), object storage (S3_*),
  IP geolocation (GEOIP_PROVIDER — "maxmind" reads a local file and makes no
  network call at all), traces (OTEL_EXPORTER_OTLP_ENDPOINT), the plugin
  catalogue (PLUGIN_CATALOGUE_URL), the update check (UPDATE_CHECK), and any
  connector a workspace sets up.

  There is no usage telemetry, no analytics and no licence check. The one
  thing that can reach this project is the update check (UPDATE_CHECK), and
  it is off. Turned on, it asks simitless.org once a day whether a newer
  release exists, sending the version you run; we count how many instances
  asked, per day and per version. SCHEMA_TELEMETRY is off by default and,
  when on, records into YOUR database for YOUR /admin screens — it is not a
  channel to anywhere.

  /admin reports each of these back to you, and says which are still a
  decision nobody has made. Full detail: docs/OPERATIONS.md.
NOTICE
}

# Who can open /admin, said accurately.
#
# This used to be one unconditional sentence telling the operator to put an
# address in ADMIN_EMAILS and restart — printed even when they had just
# answered the prompt above and the address was already in the file. Being
# told to go and do the thing you just did is how somebody concludes the
# prompt did nothing, and it is why POSITION.md still listed first-run admin
# as an open gap after B63 had closed most of it.
admin_notice() {
  configured=$(grep -E '^ADMIN_EMAILS=.+' "$ENV_FILE" | head -1 | cut -d= -f2- || true)
  if [ -n "$configured" ]; then
    # Listed is not enough on its own: whoever signs up first with a listed
    # address would otherwise win the role, so the address has to be proved
    # too. Without SMTP there is no link to click, and a shell on this box is
    # the one channel a stranger cannot reach.
    echo "self-host: $configured can open /admin once the address is proved — sign up with it, then either follow the verification email or run:"
    echo "  docker compose -f $COMPOSE_FILE exec server pnpm admin:verify $configured"
  else
    echo "self-host: nobody can open /admin yet. Add ADMIN_EMAILS=you@example.com to $(pwd)/$ENV_FILE and restart, or re-run this with --admin you@example.com."
  fi
}

if [ "$START" = no ]; then
  echo "self-host: --no-start given, not starting anything."
  admin_notice
  outgoing_notice
  exit 0
fi

echo "self-host: building and starting (first run pulls images and compiles — several minutes)"
# The compose file does the ordering: its one-shot `migrate` service brings
# every workspace schema up to date and must exit 0 before the server starts,
# and Caddy waits for the server to report ready. So a stack that answers
# below is also a stack whose schema is current — which is what makes the
# upgrade path in docs/SELF-HOSTING.md a re-run rather than a procedure.
#
# `up` itself fails when a step it waits on does, and under `set -e` that
# would end the script on compose's own last line. Say where to look instead:
# a migration that failed is the one failure here the server's logs do not
# contain.
if ! docker compose -f "$COMPOSE_FILE" up -d --build; then
  echo "self-host: the stack did not start. Look at the migration step first, then the server:" >&2
  echo "  docker compose -f $COMPOSE_FILE logs --tail 50 migrate" >&2
  echo "  docker compose -f $COMPOSE_FILE logs --tail 50 server" >&2
  exit 1
fi

scheme=https
[ "$DOMAIN" = localhost ] && scheme=https # Caddy issues a local cert for localhost too
url="$scheme://$DOMAIN"

echo "self-host: waiting for $url/api/ready"
i=0
while [ "$i" -lt 90 ]; do
  if curl -fsS -k "$url/api/ready" >/dev/null 2>&1; then
    echo "self-host: up — open $url"
    admin_notice
    outgoing_notice
    exit 0
  fi
  i=$((i + 1))
  sleep 2
done

echo "self-host: it did not answer within three minutes." >&2
echo "  docker compose -f $COMPOSE_FILE logs --tail 50 server" >&2
exit 1
