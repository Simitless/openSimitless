# Self-hosting Simitless

Everything here works on a plain Linux box with Docker. There is no hosted
service to sign up for, no licence key, no feature held back for a paid tier:
SSO, SAML, SCIM, passkeys, two-factor, step-up verification and the audit trail
are all in this repository, under AGPL.

[OPERATIONS.md](OPERATIONS.md) is the reference — every environment variable,
every scheduled job, storage, quotas, monitoring, scaling. This page is the
path: the first five minutes, then upgrading, then the drills you should have
rehearsed before you need them.

---

## 1. The first five minutes

```sh
git clone https://github.com/Simitless/openSimitless.git simitless
cd simitless
./scripts/self-host.sh --domain apps.example.com --admin you@example.com
```

That is the whole of it. The script needs Docker and nothing else — no Node, no
pnpm — and it:

- writes `.env`, **generating** `POSTGRES_PASSWORD` and `BETTER_AUTH_SECRET`
  (48 characters each, from `openssl` or `/dev/urandom`), and `chmod 600`s it;
- starts `docker-compose.prod.yml` — Caddy in front, the API and the static web
  build behind it, Postgres underneath, and a one-shot `migrate` step that
  brings every workspace schema up to date before the API starts (§2);
- waits until `/api/ready` answers, then prints the URL.

Leave `--domain` off for a local trial and it uses `localhost` with a
Caddy-issued local certificate. Point a real domain's A record at the box
before using it, because Caddy will try to get a public certificate for it on
first request.

**Re-running is safe and boring.** An existing value is never overwritten, and
that is a correctness property rather than politeness: `POSTGRES_PASSWORD` is
baked into the database volume at first boot, so regenerating it gives a stack
that cannot authenticate against its own data, and rotating
`BETTER_AUTH_SECRET` signs everybody out and invalidates every pending
verification link. The one thing an explicit flag *does* change is `--domain`,
because moving a deployment from `localhost` to a real name is a thing people
do and a flag that quietly did nothing would be diagnosed as a TLS fault.

**Becoming an admin.** The first account you create is an ordinary account.
Platform admin is deployment-level rather than a role somebody can grant
themselves — put your address in `ADMIN_EMAILS` (the `--admin` flag does it)
and restart the server container. Then sign up with that address and **prove
it**: a listed address that nobody has verified is refused, because otherwise
whoever registered it first — not necessarily you — would be the admin. With
SMTP configured, follow the verification email. Without it, run this on the
server; it asks for the account's password, so it cannot be used to adopt an
account somebody else registered:

```sh
docker compose -f docker-compose.prod.yml exec server pnpm admin:verify you@example.com
```

It signs the account out everywhere and discards any API tokens, passkeys and
two-factor enrolment it held — anything enrolled before the address was proved
may not have been yours. Sign in again, and `/admin` opens.

### What you should set before real use

| Setting | Why |
| --- | --- |
| `SMTP_URL`, `EMAIL_FROM` | Without them the platform cannot send an invitation, a password reset, or the "somebody signed in from a new device" warning. Everything else works; those silently do not. |
| `ADMIN_EMAILS` | `/admin`, and where security notices go. |
| `MAX_ENTRIES_PER_WORKSPACE`, `MAX_STORAGE_MB_PER_WORKSPACE` | Unset means unbounded. Fine for a team, not for anything with sign-up open. |
| `S3_*` | Only if you would rather not keep uploads on the box's disk. Local disk is a supported answer, not a fallback. |
| `GEOCODER_URL` | The other thing that leaves by default, and the heavier of the two: address search sends what a member typed to OpenStreetMap's Nominatim. Point it at your own, or set it empty to turn address search off entirely. |
| `MAP_TILE_URL` | The one thing a member's browser fetches from outside this deployment, and only on a screen with a map. Left alone, tiles come from OpenStreetMap's public servers, which learn roughly where somebody is looking and from which address. If you self-host *because* of that kind of question, point this at your own tile server. `/admin` reports it as an open decision until you do. |
| `ROUTER_URL` | Empty, so nothing leaves: maps measure in a straight line. Name an OSRM server and a map can also give the way by road. |

Everything else has a working default, and `.env.example` documents every key —
there is a test that fails the build when a config key is added without being
described there.

**Where settings go.** In `.env`, beside `docker-compose.prod.yml`: one
`KEY=value` a line, the same names as `.env.example`. The server and the
migration step are given the whole file. Apply a change with
`docker compose -f docker-compose.prod.yml up -d`, which recreates the
containers whose settings changed.

A few settings are worked out by the compose file from `DOMAIN` and
`POSTGRES_PASSWORD` and cannot be overridden from `.env`: the database URLs,
`CORS_ORIGIN`, `WEB_URL`, `BETTER_AUTH_URL`, the data directories, `PORT` and
`NODE_ENV`. That is deliberate. A `.env` started from `.env.example` with a
development database URL left in must still reach this stack's own Postgres.

This needs Docker Compose 2.24 or newer. And it was not always so: until B120
the server received only the two dozen settings the compose file named, and
the rest of `.env` did nothing, `GEOCODER_URL` and `MAP_TILE_URL` in the table
above among them. If you set one of those on an older checkout, it takes
effect on the first `up` after upgrading; read your `.env` once before you do.

---

## 2. Upgrading

```sh
git pull
docker compose -f docker-compose.prod.yml up -d --build
```

**Knowing there is something to upgrade to.** Releases are tagged `vX.Y.Z`
and published, with their notes, at
<https://github.com/Simitless/openSimitless/releases>; one marked
`[security]` fixes a security issue. To pull a release rather than whatever
is on `main`, `git checkout vX.Y.Z` before the second command. If you would
rather `/admin` told you, set `UPDATE_CHECK=true`: once a day the server asks
simitless.org for the latest release, sending the version you run and
nothing else, and the project counts how many instances asked, per day and
per version (B151, and [OPERATIONS.md](OPERATIONS.md) §Update check). It is
off unless you set it.

That is the procedure, and the migrations are part of it — but not part of the
server's boot, and the difference matters if you ever start containers by
hand. Two kinds run:

- **Control plane** (accounts, the workspace registry): the server applies
  these itself on boot, before it listens.
- **Every workspace's schema** (tables, records): the one-shot `migrate`
  service in `docker-compose.prod.yml` applies these, and the server does not
  start until it has **exited 0**. Doing it at boot would make every restart
  take longer with every tenant — measured in minutes at a few hundred
  workspaces — so it is a deploy step instead, and compose runs it on every
  `up`.

So a server answering `/api/ready` is also a server whose schemas are current.
Both kinds are tracked per schema in a `_migrations` table and are idempotent:
an `up` that finds nothing to do does nothing. If `up` fails with *service
"migrate" didn't complete successfully*, `docker compose -f
docker-compose.prod.yml logs migrate` names the workspace and the error; the
old server keeps running until you fix it and `up` again.

Running the stack some other way (Kubernetes, a PaaS, plain `docker run`)?
Run `./node_modules/.bin/tsx src/db/migrate.ts` from the server image — or
`pnpm db:migrate` from a checkout — against the new release **before** its
servers take traffic.

**If you upgraded before this step existed** (any compose file without a
`migrate` service), your workspace schemas were never migrated: the server
used to say it did this on boot, and did not. The first `up` with the current
file will apply everything outstanding at once. That includes
`0033_datetime_utc_instants.sql`, which asks one question only you can answer
— read [OPERATIONS.md §The 0033 datetime migration](OPERATIONS.md) and set
the zone first if it applies to you. Take the dump in §3 before that `up`.

**Before a major upgrade, take the dump in §3.** Migrations here have so far
been additive, and the project has no policy of promising that forever; a
five-second `pg_dump` is what turns "the upgrade went wrong" from an incident
into an afternoon.

**Downgrading is not supported.** If a migration has run, the old build may not
understand the schema it finds. Restore the dump instead.

---

## 3. The backup drill — rehearse it

Two Postgres databases (plus any dedicated data-plane databases) and the
uploads directory. Read the variables out of your own `.env`:

```sh
set -a; . ./.env; set +a
docker compose -f docker-compose.prod.yml exec -T postgres \
  pg_dump -U simitless simitless_control | gzip > control-$(date +%F).sql.gz
docker compose -f docker-compose.prod.yml exec -T postgres \
  pg_dump -U simitless simitless_data | gzip > data-$(date +%F).sql.gz
docker run --rm -v simitless_uploads:/u -v "$PWD":/out alpine \
  tar czf /out/uploads-$(date +%F).tar.gz -C /u .
```

**Restore order: control → data → uploads.** The control plane holds the
workspace registry and the routing table, so a data plane restored first has
nothing pointing at it.

A backup nobody has restored is a hypothesis. Rehearse it on a second machine,
or on the same one with a different compose project name (`-p simitless-drill`)
so the volumes do not collide, and confirm you can sign in and open a record.
Do it once now rather than for the first time during an incident.

The platform also takes **application-level snapshots** — per-workspace zips of
app definitions and records, restorable as a new app from the workspace
settings screen. Those are a different tool for a different problem (a person
who deleted something), not a substitute for the dumps above. See
[OPERATIONS.md §Backups](OPERATIONS.md).

---

## 4. When it does not come up

The script waits three minutes for `/api/ready` and then tells you where to
look. In order of how often it is the answer:

| Symptom | Usually |
| --- | --- |
| `up` fails: *service "migrate" didn't complete successfully* | A workspace schema failed to migrate, so the new server was not started. `docker compose -f docker-compose.prod.yml logs migrate` names the workspace and the SQL error. |
| `/api/ready` never answers, `server` restarting | Read `docker compose -f docker-compose.prod.yml logs --tail 50 server`. A bad `CONTROL_DATABASE_URL` or a missing required env var says so on the first line. |
| `/api/ready` answers 503 | The server is up but cannot reach Postgres (or Redis, if `REDIS_URL` is set); the body says which. `/api/health` is liveness only and will still say ok. |
| Uploads fail with `EACCES` | The uploads volume is owned by root — the server runs as `node`. The compose file's `volume-owner` step fixes that on `up`; a stack run without it needs `chown -R 1000:1000` on the volume once. |
| Browser shows a certificate warning | `DOMAIN=localhost` — expected, Caddy issues a local certificate. On a real domain it means the A record does not point here yet. |
| Sign-up works, no email arrives | `SMTP_URL` unset. The account exists; the verification mail was never sent. |
| Everything works, `/admin` is 403 | Your address is not in `ADMIN_EMAILS`, the server was not restarted after adding it, or the address is not verified yet — the 403 says which; `pnpm admin:verify` (above) fixes the last. |
| `admin:verify` says the password does not match | Somebody else registered your address before you did. Use "forgot password" on the sign-in page (without SMTP the link is in the server log): the reset proves the address, discards whatever the other person enrolled, and makes the account yours. |
| Uploads fail above a size | `MAX_STORAGE_MB_PER_WORKSPACE`, or the reverse proxy's own body limit if you replaced Caddy. |

---

## 5. What you are responsible for

Self-hosting means these are yours, and the platform will not do them for you:

- **Backups**, per §3. Nothing offsite happens by default.
- **TLS renewal** is Caddy's, automatically, as long as port 80 stays reachable.
- **Customers' own domains** are served by the same Caddy, each with a
  certificate obtained the first time it is visited, once the domain is
  verified in the app. Ports 80 and 443 have to be reachable directly for
  those names. What a customer puts in DNS, and what changes with a CDN in
  front, is in [OPERATIONS.md](OPERATIONS.md) §Custom domains.
- **Postgres upgrades** — the compose file pins a major version on purpose; a
  major-version jump needs `pg_upgrade` or a dump/restore.
- **Watching the disk.** Uploads and Postgres share the box's disk unless you
  configured S3. `/admin` shows per-workspace storage; the machine's own free
  space is yours to watch.
- **Deciding who may sign up.** An open deployment mints accounts from
  unauthenticated requests (that is what template demos and portals are for);
  if that is not what you want, put it behind your IdP — see
  [OPERATIONS.md](OPERATIONS.md) for the four OIDC variables, and SAML and SCIM
  beside them.

## 6. Not a container

Nothing above requires Docker in principle: it is a Node server, a static
bundle and a Postgres. `README.md` has the from-source path, and
`OPERATIONS.md §Scaling` covers running several API instances behind a load
balancer with `REDIS_URL` set so realtime events reach every one of them.
