# Operations guide

How to run Simitless Platform in production: configuration, storage, monitoring,
backups and scaling. Development setup lives in the root README.

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `NODE_ENV` | `development` | Set `production` in prod (enforces a real auth secret). |
| `PORT` | `3001` | API port. |
| `CORS_ORIGIN` | `http://localhost:5173` | Comma-separated allowed origins. |
| `CONTROL_DATABASE_URL` | dev localhost | Control-plane Postgres (users, workspaces, routing). |
| `DATA_DATABASE_URL` | dev localhost | Default shared data-plane Postgres. |
| `BETTER_AUTH_URL` | `http://localhost:3001` | Auth base URL — set to the public API origin in prod. |
| `BETTER_AUTH_SECRET` | dev placeholder | Session/token signing secret. **Required in production** — the server refuses to boot with the dev default. It also encrypts stored TOTP secrets and recovery codes (B55), so rotating it locks every enrolled account out of its second factor: plan a rotation as "everyone re-enrols", not as a silent config change. It is also the key under which each person's vote is filed (B105), so after a rotation nobody's earlier vote is recognised as theirs: tallies stay as they are, and everybody can vote once more. |
| `CREDENTIALS_SECRET` | falls back to `BETTER_AUTH_SECRET` | Encrypts stored workspace credentials (AES-256-GCM). **Set it explicitly**: if it is unset and you rotate `BETTER_AUTH_SECRET`, every stored credential becomes undecryptable. |
| `WEB_URL` | `http://localhost:5173` | Public web app URL used in email links. **B56:** passkeys are bound to this URL's domain, and are not offered at all unless it is https (or localhost) — WebAuthn is a secure-context API, so enrolling anywhere else mints credentials the browser later refuses. |
| `SMTP_URL` | unset | `smtp://user:pass@host:587`; unset = emails logged only. Every send is recorded in `email_log`. A server that has not connected in 10 s, greeted in 10 s or answered in 30 s is given up on and the send recorded as `failed` (B159); a query on the URL overrides any of them, e.g. `?connectionTimeout=30000`. Sign-up, sign-in and reset mails are sent after the request has been answered, so a broken mail server shows up in `email_log` and the server log, not as a visitor waiting. |
| `EMAIL_FROM` | `Simitless <no-reply@localhost>` | From header. |
| `UPLOADS_DIR` | `./uploads` | Local file-storage root (when S3 is off). |
| `S3_BUCKET` | unset | Setting this switches file storage to S3. |
| `S3_ENDPOINT` | `https://s3.amazonaws.com` | S3-compatible endpoint (MinIO, R2, Scaleway…). |
| `S3_REGION` | `auto` | S3 region. |
| `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | — | S3 credentials. |
| `S3_SIGNED_URL_TTL` | `3600` | Presigned GET lifetime (seconds). |
| `MAX_STORAGE_MB_PER_WORKSPACE` | `0` | Per-workspace storage cap in MB, **both drivers**; `0` = unlimited. Override per workspace with `settings.quotaStorageMb`. |
| `INCOMPLETE_UPLOAD_DAYS` | `7` | Multipart uploads left unfinished this long are aborted by the nightly audit. Set the bucket's lifecycle rule too — that one works when the server does not. |
| `REDIS_URL` | unset | Shared store for **edit locks, rate-limit counters, scheduler dedup and the realtime event fan-out** across instances. Without it each process counts alone and realtime events stay in-process — see §Scaling. |
| `SENTRY_DSN` | unset | Enables Sentry error monitoring. |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | unset | OTLP traces endpoint (e.g. `http://localhost:4318/v1/traces`); enables OpenTelemetry auto-instrumentation of http/fastify/pg. |
| `HISTORY_RETENTION_DAYS` | `0` | `> 0` prunes entry-history snapshots older than N days. `0` = keep forever. **Destroys audit history** — see §Scheduled jobs. |
| `ACTIONS_RETENTION_DAYS` | `0` | `> 0` prunes `user_actions` rows older than N days. `0` = keep forever. |
| `AI_FREE_PROVIDER` / `AI_FREE_MODEL` / `AI_FREE_BASE_URL` / `AI_FREE_API_KEY` | unset | A cheaper provider for workspaces not on a paying plan. Unset = no tiering. |
| `SCHEMA_TELEMETRY` | `false` | M37 phase 0 corpus collection. **One of two gates** — the workspace must consent too. Nothing leaves the instance. Accepts `true`/`false`, `1`/`0`, `yes`/`no`, `on`/`off`; anything else stops the server at boot. (It used to read any non-empty value, `false` included, as on.) |
| `SCHEMA_TELEMETRY_RETENTION_DAYS` | `0` | Days of corpus kept; `0` = forever, which is rather the point of a corpus. |
| `AI_PAID_PLANS` | unset | Comma-separated `settings.plan` values that get the standard provider. Anything else is free. |
| `AI_MAX_CONCURRENCY` | `0` | AI calls in flight at once; `0` = unbounded. **Set it when you run the model yourself** — see §Self-hosted AI. |
| `AI_QUEUE_MAX_WAIT_MS` / `AI_QUEUE_MAX_DEPTH` | `30000` / `100` | How long a caller waits for capacity, and how many may wait. Past either: 503 + `Retry-After`. |
| `BANDWIDTH_RETENTION_DAYS` | `400` | Prunes `workspace_bandwidth` day-rows older than N days. **Defaults ON**, like the perf archive. 400 rather than 365 so this month can still be compared with the same month last year. |
| `TIMINGS_RETENTION_DAYS` | `90` | Prunes `page_timings` (B32 perf archive) older than N days. `0` = keep forever. **Defaults ON**, unlike the two above — this table grows with traffic, not with the platform. |
| `DORMANT_ACCOUNT_DAYS` | `0` | `> 0` warns accounts dormant for N days, then **deletes** them after the grace period. `0` = never. |
| `DORMANT_DELETE_GRACE_DAYS` | `60` | Days between the dormancy warning email and deletion. |
| `DEMO_REAP_IDLE_DAYS` | `30` | Reclaim guest-only workspaces (one-click template demos) idle this long. `0` = never. Never touches a workspace with a signed-up member or more than one member. |
| `DOMAIN_RECHECK_GRACE_DAYS` | `7` | Days a custom domain may keep failing its challenge before losing verified status. `0` = record failures, never expire. |
| `CUSTOM_DOMAIN_TARGET` | unset (the host of `WEB_URL`) | The host name a customer points their own domain at; the custom domains screen shows it as the `CNAME` to create. Set it when the platform's own name goes through a CDN and customers need a second, DNS-only name — see §Custom domains. |
| `GEOIP_PROVIDER` | *(unset)* | **B59:** `maxmind` reads a local GeoLite2/GeoIP2 City file — no network call, no third party, and the recommended setting. `http` calls `GEOIP_URL` instead, which is easier to run and **makes that service a processor of your users' IP addresses**: an IP is personal data, so record it in your processing register before turning this on. Unset (the default) means no lookup happens and the sign-in risk score falls back to device and network history. |
| `GEOIP_MAXMIND_DB` | `""` | Path to the `.mmdb` for `GEOIP_PROVIDER=maxmind`. A missing or stale file degrades to *unknown location*; it never fails a sign-in. |
| `GEOIP_URL` / `GEOIP_TOKEN` | `""` | Endpoint for `GEOIP_PROVIDER=http` (`{ip}` marks where the address goes) and its bearer token. Two-second timeout, and every failure reads as *unknown*. |
| `MAP_TILE_URL` | OpenStreetMap's public tile server | **B73:** where a map draws its tiles, and **the only host a member's browser reaches on its own** (`apps/web/src/thirdParties.test.ts` keeps that list honest). A tile request tells whoever serves it roughly where somebody is looking and from which address, so if this deployment holds its own data it can hold this too — point it at tileserver-gl, a Mapnik stack or a commercial provider and nothing leaves. `{z}`, `{x}`, `{y}` and an optional `{s}` are filled in by the client. Left at the default, `/admin`'s readiness screen reports it as a **decision nobody has made**, not as a tick; OSM also ask that heavy users run their own ([tile usage policy](https://operations.osmfoundation.org/policies/tiles/)). |
| `GEOCODER_URL` | OSM's public Nominatim | **B74:** where an address becomes coordinates. Heavier than `MAP_TILE_URL` above: a tile request says roughly where somebody looked, this sends the address they **typed**, in full. `{q}` marks where the query goes, and the response is read as Nominatim's — so point it at a Nominatim you run, or anything speaking its search API. **Empty turns address search off**: the route answers `501` and names this key, rather than pretending to be broken, and there is no fallback to the public service. Left at the default, `/admin` reports it as a decision nobody has made. |
| `ROUTER_URL` | `""` | **B169:** where a map's "By road" gets its distance, time and line, read as OSRM's route service (`…/route/v1/driving/{from};{to}?overview=full&geometries=geojson`; `{from}` and `{to}` are filled in as `lng,lat`). The server asks, so what leaves is two points and not whose they are. Empty, the default, hides the button: OSRM's public server is a demonstration that asks not to be built on, so there is no default to give. |
| `MAP_TILE_ATTRIBUTION` | OpenStreetMap's | Attribution HTML shown on the map. Most tile licences require one — check the terms of whatever you point `MAP_TILE_URL` at before changing this. |
| `STEP_UP_TTL_MINUTES` | `15` | **B57:** how long a step-up proof stands before bulk export, the app zip, a backup download or a bulk print asks again. `0` turns the gate off. API tokens are never asked (a script cannot answer), and neither is a guest account, which has no password, no second factor and no directory behind it. An **SSO-only account is asked** (B61): it is sent back to `OIDC_ISSUER` with `prompt=login` and `max_age=0`, and an `auth_time` older than five minutes is refused — so an IdP that quietly ignores the re-authentication request does not buy a proof. |
| `MAX_ENTRIES_PER_WORKSPACE` | `0` | Per-workspace entry quota; `0` = unlimited. |
| `MAX_APPS_PER_WORKSPACE` | `0` | Per-workspace application quota; `0` = unlimited. |
| `MAX_CUSTOM_DOMAINS_PER_WORKSPACE` | `10` | Custom domains one workspace may claim, proved or not; `0` = unlimited. On by default because every claimed name can have a certificate ordered for it. A plan (`customDomains`) or `workspaces.settings.quotaCustomDomains` raises one workspace. |
| `MAX_APPS_PER_USER` | `0` | Apps one user may create in a workspace; `0` = unlimited. |
| `MAX_APPS_PER_USER_PER_HOUR` | `30` | Apps one user may create per hour (anti-runaway); `0` = off. |
| `MAX_WORKSPACES_PER_USER` | `0` | Workspaces one user may **own**; `0` = unlimited. Membership of somebody else's workspace does not count. A plan raises it with `maxWorkspacesPerUser` — see *Plans* under Scaling. |
| `ADMIN_EMAILS` | empty | Comma-separated emails allowed on `/api/admin` + `/admin` — once the account at that address has **verified** it (see §Admin). |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | empty | B28: offer Google sign-in to **portal end-users**. Both or neither — a half-set pair offers nothing. Redirect URI to register with the provider: `<BETTER_AUTH_URL>/api/auth/callback/google`. Maker sign-in is unaffected. |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | empty | The same for GitHub; callback `<BETTER_AUTH_URL>/api/auth/callback/github`. |
| `TRUST_PROXY` | unset (`1` in `docker-compose.prod.yml`) | Trust `X-Forwarded-For` when behind a reverse proxy: `1` (one hop — Caddy/nginx on the same host), `true` (whole chain), or a comma-separated list of trusted addresses/CIDRs. **Required for the per-IP limits below to mean anything** — see §Abuse protection. The compose stack sets `1` because Caddy is always exactly one hop in front of it; with a CDN in front of Caddy it is **not** `2` but a list, and Caddy needs `TRUSTED_PROXIES` too — see §Custom domains, "A CDN in front". A count trusts a hop only when the peer presenting it is on a private or loopback address (Fastify 5.12 dropped bare hop counts because they let a direct client spoof the header); a proxy on a public address is listed by IP/CIDR instead. |
| `SHUTDOWN_DRAIN_MS` | `0` | On `SIGTERM`, how long `/api/ready` answers `503` before the server stops listening — the window a load balancer has to stop sending it traffic. See §Monitoring. |
| `RATE_LIMIT_SIGNUP_PER_HOUR` | `50` | Accounts one address may mint per hour (sign-up, guest sign-in, magic link). `0` = off. |
| `RATE_LIMIT_WORKSPACES_PER_HOUR` | `30` | Workspaces one address may create per hour. `0` = off. |
| `AI_PROVIDER` | unset | `anthropic` or `openai-compatible`. Set it (with `AI_MODEL`) and **every workspace gets AI without configuring anything** — see §AI below. Unset = each workspace must bring its own key. |
| `AI_MODEL` / `AI_BASE_URL` / `AI_API_KEY` | unset | The platform provider's model, endpoint and key. A workspace's own configuration always overrides them. |
| `AI_PRICES` | unset | JSON `{"<model prefix>": {"input": µ¢/Mtok, "output": µ¢/Mtok}}`. Overrides the built-in table completely. **Set this from your provider's current rate card if you charge for AI** — the built-in one is a starting point, not a promise. |
| `AI_PRICE_DEFAULT_INPUT` / `_OUTPUT` | `0` | What a model the price table does not know costs, µ¢ per million tokens. Zero suits a local model that genuinely costs nothing; anyone selling AI should set it so an unrecognised model is bounded rather than unmetered. |
| `AI_MAX_SPEND_PER_DAY_PER_WORKSPACE` | `0` | Money one workspace may spend per UTC day, in micro-cents (`50000` = 50¢). `0` = unlimited. |
| `AI_CALLS_PER_HOUR_PER_USER` | `0` | AI requests one user may make per hour across every AI feature. `0` = unlimited. |
| `AI_TOKENS_PER_DAY_PER_WORKSPACE` | `0` | Tokens (input + output) a workspace may spend per UTC day. `0` = unlimited. The blunter form of the spend cap above; both may be set, and either tripping refuses the call. |
| `RATE_LIMIT_PUBLIC_PER_MINUTE` | `120` | Requests one address may make per minute to the unauthenticated read surfaces (open apps, shared views, create links, the template catalogue, portals). `0` = off. |
| `RATE_LIMIT_SIGNIN_PER_IP` / `RATE_LIMIT_SIGNIN_PER_ACCOUNT` | `300` / `30` | Credential guesses per 15 minutes — password sign-in, second factor, step-up — counted per address **and** per account at once, in the shared store (Redis when `REDIS_URL` is set). `0` = off. |
| `BACKUP_KEEP_DAILY` | `0` | `> 0` arms the nightly per-workspace snapshot sweep (03:40) and keeps the newest N snapshots. `0` = sweep off (manual backups still work). |
| `BACKUP_KEEP_WEEKLY` | `0` | Additionally keep the newest snapshot of each of the last M ISO weeks. |
| `BACKUPS_DIR` | `./backups` (`/data/backups`, a volume, in `docker-compose.prod.yml`) | Archive root for the local driver; with `S3_BUCKET` set, archives go to `backups/` keys instead. |
| `TERMS_VERSION` | `1` | Current platform-terms version. **Bumping it re-prompts every signed-in account** with a one-click re-acceptance banner; each acceptance is stored per (user, version) in `terms_acceptances` as the consent evidence trail. |
| `PLATFORM_TERMS_URL` | unset | Where your real Terms of Service live. Unset = the built-in `/terms` page. Every consent link (signup checkbox, banner) points here when set. |
| `PLATFORM_PRIVACY_URL` | unset | Same for the privacy policy; unset = the built-in `/privacy` page. |

## File storage

Objects are keyed by where they belong, as deep as the uploader could say:

```
<workspaceId>/<appId>/<typeId>/<name>-<8 hex>.<ext>   a record's file
<workspaceId>/<appId>/<name>-<8 hex>.<ext>            an app's own asset (its icon)
<workspaceId>/<name>-<8 hex>.<ext>                    a workspace asset
```

The name is the one the uploader chose, folded to lowercase ASCII with one
separator, so a bucket listing or a restored directory says what is in it. The
eight hex characters are what make two uploads of `scan.pdf` two objects. The
record id is deliberately **not** in the path: a file is uploaded before the
record exists, so it could only be added by moving the object afterwards, and
its URL is already stored in rich-text bodies, exports and share pages by then.

- **Local (default):** bytes under `UPLOADS_DIR/<key>`, served at `/files/<key>`.
  Back this directory up together with the databases.
- **S3:** set `S3_BUCKET` (+ endpoint/credentials). Clients receive a stable
  `/api/workspaces/:id/files/<rest of key>` URL that 302-redirects to a fresh
  presigned GET on every request, so stored links never expire and workspace
  membership is enforced. Works with any S3-compatible store — MinIO, R2,
  Scaleway, Backblaze.

### Who may read a stored file

Both drivers answer this the same way, and the rule is **either** of:

- a **signed, expiring token** on the URL — how a public app, a portal or a
  share link shows an image to somebody with no account; or
- a **session belonging to a member** of the file's workspace.

Anything else is 403. On local disk that is `/files/*`, checked in `app.ts`; on
S3 it is `/api/workspaces/:id/files/*` (`routes/fileAccess.ts`), which then
redirects to a short-lived presigned GET. The signature covers *the object*,
not the URL, so one token cannot be lifted onto a neighbouring file.

Tokens are minted on the way out, by the public/portal/share routes
themselves, and last ten minutes — long enough to render a page, short enough
that a forwarded link stops working.

### Direct-to-bucket upload (S3 only)

With S3 configured, the browser uploads **straight to the bucket**; the bytes
never pass through the server. This is what makes multi-gigabyte files
possible at all — the proxy upload reads the whole file into server memory, so
twenty concurrent 2 GB uploads would be forty gigabytes of RSS.

Files over 16 MiB use S3 **multipart upload**: 8 MiB parts (doubling as needed
to stay under S3's 10,000-part limit), uploaded a few at a time, each retried
on its own. A failed part does not restart the file. The ceiling is
`MAX_UPLOAD_MB` (default 5120) or S3's own 5 TB, whichever is lower.

The server never accepts a key from the client — it mints one and signs a write
to that object only. A presigned URL is a capability, and a client that could
name its own key could write anywhere in the bucket.

**Two bucket settings are required, and neither fails loudly if missed:**

1. **CORS**, allowing `PUT` and `POST` from your web origin, and — the one
   people miss — **exposing the `ETag` header**. Multipart completion names
   each part by its ETag; without `ExposeHeaders: ETag` the browser cannot read
   it and every large upload fails at the last step. The client says so
   explicitly when it happens.

   ```json
   [{"AllowedOrigins": ["https://app.example.com"],
     "AllowedMethods": ["GET", "PUT", "POST", "HEAD"],
     "AllowedHeaders": ["*"],
     "ExposeHeaders": ["ETag"]}]
   ```

2. **An `AbortIncompleteMultipartUpload` lifecycle rule** (7 days is a sensible
   value). Object stores **bill for the parts of an incomplete multipart
   upload**, and those parts do not appear in an ordinary listing — an upload
   abandoned by a closed browser tab is a charge nobody can see. The client
   aborts explicitly when it can, and the nightly storage audit aborts what it
   finds older than `INCOMPLETE_UPLOAD_DAYS`; this rule is what still works
   when the server is not running, so set it anyway.

`docker-compose.dev.yml --profile s3` brings up MinIO with both configured, for
checking this locally before you trust it in production.

A flat `<workspaceId>/<uuid>-<name>` was written before this and is still read
and still deletable; nothing produces it any more, and there is no migration —
old objects keep their old keys.

### How much a workspace is storing

`workspace_storage` holds bytes and object count per workspace. Uploads and
deletes adjust it as they happen; the nightly audit lists the store and *sets*
it, stamping `measured_at`. Both halves matter: the increment is what makes
`MAX_STORAGE_MB_PER_WORKSPACE` enforceable before bytes are accepted, and the
measurement is what makes it true. A figure with no `measured_at` is an
accumulated total that has never been checked against the bucket.

The cap applies to **both drivers**. It used to be a walk of the uploads
directory, which meant it applied on local disk and nowhere else — the one
deployment where storage is a bill had no cap on it. Override it per workspace
with `workspaces.settings.quotaStorageMb` (`PATCH /api/admin/workspaces/:id/quota`).
`0` means unlimited, in the environment and in the override alike.

Members read their own figure at `GET /api/workspaces/:id/storage`; the admin
workspaces list carries it per workspace, and `/api/admin/stats` carries the
platform total.

**Workspaces that predate this read as 0 bytes until their first audit.** That
is deliberate — backfilling a number nothing observed would turn a guess into
data — and the wait is at most one night. `POST /api/admin/storage/audit` runs
the whole platform now, `POST /api/admin/workspaces/:id/storage/audit` runs one.

### Bandwidth: how much a workspace *serves*

Storage is a level; bandwidth is a flow, and on an object store it is usually
the larger line — egress is billed per gigabyte served, storage per
gigabyte-month. A workspace collaborating on video is cheap to keep and
expensive to serve, and until `workspace_bandwidth` existed nothing counted it.

`workspace_bandwidth` holds bytes, response count and `unmeasured` per
workspace **per day** (UTC). Read it at `GET /api/workspaces/:id/bandwidth`
(month-to-date plus a row per day), on the admin workspaces list, and as a
platform month-to-date total on `/api/admin/stats`.

Bytes are attributed from the `:workspaceId` route parameter, or from the first
segment of a `/files/` path. A response belonging to no workspace — sign-in,
health, the public template catalogue — is **not attributed** rather than
attributed to whichever workspace was handy.

**What the figure is worth depends on the driver, and the column that says so
is `unmeasured`:**

- **Local:** measured. The bytes leave through this process and the response's
  own `Content-Length` is counted.
- **S3:** the bytes go from the bucket to the browser without touching this
  server, so what is counted is the **size of the object whose download was
  authorised**. That over-counts a cancelled download, a 304 and a range
  request. Sizes are learned for free from uploads and, on a miss, by a
  background HEAD that never delays the redirect; a read whose size is not yet
  known is recorded in `unmeasured` rather than estimated. Your store's own
  access logs remain the authority for what is billed.

Counts are buffered in memory and flushed every 30 seconds (and on shutdown),
because a row per HTTP response would roughly double the platform's write load
to maintain a number whose reporting window is a month. A hard kill loses at
most the last interval. Rows are pruned after `BANDWIDTH_RETENTION_DAYS`.

**There is no egress cap, and that is deliberate.** A storage cap refuses an
upload: bounded, reversible, and the person can delete something. An egress cap
takes a customer's public app off the air mid-month, for visitors who did
nothing wrong and can do nothing about it — the hard wall COMMERCIAL.md §3.1
argues against, in its most damaging form. Measure it, show it, bill it. The
per-IP limits under §Abuse protection are what bound a scraper.

### The nightly storage audit

Runs at 04:22, after the orphan sweep. For each workspace it lists the store,
records the usage, and marks objects nothing references as orphan *candidates*
— which the sweep then re-checks against a freshly-read live set before
deleting anything. An abandoned upload is therefore removed about two grace
periods after it was made, having been found unreferenced twice by two
different passes.

It only ever judges `<ws>/<app>/<type>/<file>` objects, and that restriction is
the safety argument rather than a convenience: what a workspace references is
established by scanning entry data, which is complete for a record's files and
is not complete for anything else. An app icon lives in `applications.config`
and a workspace icon in `workspaces.settings` — neither is an entry, so an
audit that judged them would mark every branding image on the platform.

It also leaves alone anything written within `ORPHAN_GRACE_DAYS`: a direct
upload reaches the bucket *before* its record is saved, so "unreferenced" is
the normal state of a perfectly good upload while somebody is still filling in
the form.

## Scheduled jobs

Four jobs run in-process (croner), started at boot:

| Job | When | Armed by |
| --- | --- | --- |
| Scheduled workflows | every minute | workflows with trigger kind `schedule` + a `cron` expression |
| Workspace backups | 03:40 daily | `BACKUP_KEEP_DAILY > 0` |
| Retention sweep, orphan sweep and storage audit | 04:22 daily | always — the retention *windows* are each opt-in, but the orphan sweep and the storage audit are not |
| Dormant accounts | 04:52 daily | `DORMANT_ACCOUNT_DAYS > 0` |
| Custom-domain re-verification | 02:15 daily | always (expiry needs `DOMAIN_RECHECK_GRACE_DAYS > 0`) |
| Demo reaper | 01:35 daily | `DEMO_REAP_IDLE_DAYS > 0` (default 30) |

**Whose clock.** A workflow's schedule and a connector's sync schedule are
read in **the workspace's time zone** (workspace settings, under Profile),
and in UTC for a workspace that has none. Never in the server's own `TZ`:
the same `0 9 * * *` runs at the same moment on every machine. On the two
clock-change days each wall-clock time runs once. A time the spring-forward
day skips runs an hour later; a time the fall-back day repeats runs the first
time only. See B112 in DECISIONS.md.

The nightly jobs in the table are the operator's, not any workspace's: their
times are on the server process's clock, which is UTC on the shipped images.

**Multi-instance:** every instance arms every job, and each run happens on
**one** of them. The nightly jobs take a Postgres advisory lock on the control
database (`modules/jobLock.ts`, one fixed key per job) and an instance that
finds it taken skips that night's run; the lock is held for at least five
minutes, so an instance whose timer fired a moment late does not find it free
and run the same pass again. The per-minute scanners (scheduled workflows,
connector syncs) contend for a per-minute Redis key when `REDIS_URL` is set,
and otherwise — or when Redis is unreachable — for a Postgres *leader* lock one
instance keeps for as long as it lives. Nothing here needs Redis to be correct;
Postgres is already a dependency of every deployment.

Before this, the nightly jobs had no lock at all — N instances meant N backup
sweeps and N dormancy passes, each emailing the same warning — and the
scanners scanned on every instance whenever Redis was absent or down.

**Retention deletes audit history.** `HISTORY_RETENTION_DAYS` prunes
`entries_history` — the same trail §History & audit describes as durable, and
the chain is hash-linked (M41), so pruning removes its oldest links: what
remains stays internally consistent but its first row no longer has a stored
parent. `ACTIONS_RETENTION_DAYS` prunes `user_actions` the same way. Both are
off by default; turning them on is a deliberate choice, not hygiene.

`TIMINGS_RETENTION_DAYS` is the exception that defaults **on** (90 days). The
perf archive holds no audit value and no personal data — the route is stored as
a pattern, never a URL — while its row count follows traffic rather than the
size of the platform, so unbounded growth is the failure mode nobody chooses on
purpose. 90 days is enough to compare a release against the one before it.

**The demo reaper deletes workspaces.** The landing page mints a real
workspace and a real app for every one-click template demo, from an anonymous
guest session — deliberately, because the demo has to be the actual product.
The reaper reclaims those once they have been idle for
`DEMO_REAP_IDLE_DAYS` (default 30), purging the workspace and then removing
guest accounts left owning nothing.

It is deliberately conservative about what it will touch. A workspace with
**any signed-up member** is never reclaimed, however long it has been quiet —
someone made an account, so it is theirs. Neither is a workspace with more than
one member, even if all of them are guests: more than one person turning up is
a collaboration, not a demo. Idleness is measured from the newest signal
available (workspace creation, or the owner's last session), and a future
timestamp from clock skew never reads as idle. Set `DEMO_REAP_IDLE_DAYS=0` to
disable it entirely.

Workspaces are purged one at a time rather than in one transaction: dropping
many relations at once exceeds `max_locks_per_transaction`, and one failure
must not roll back the rest of the sweep.

**Dormant accounts delete users.** With `DORMANT_ACCOUNT_DAYS` set, an account
with no activity for that long is emailed a warning, then deleted
`DORMANT_DELETE_GRACE_DAYS` later (default 60), following the same ownership
rules as self-deletion — a sole member's workspaces go with the account. Mark
an account `undeletable` in `/admin` to exempt it.

## Abuse protection

The platform hands out accounts for free — guest sign-in backs the "try this
template" button, and app portals let an app's own customers register — so the
account-minting paths are the cheapest thing to abuse. Three per-IP limits are
**on by default** (unlike the opt-in retention and backup jobs; a public
endpoint with no limit is a liability, not a preference):

| Limit | Covers | Default |
| --- | --- | --- |
| `RATE_LIMIT_SIGNUP_PER_HOUR` | `/api/auth/sign-up/*`, `/sign-in/anonymous`, `/sign-in/magic-link` | 50/hour |
| `RATE_LIMIT_WORKSPACES_PER_HOUR` | `POST /api/workspaces` | 30/hour |
| `RATE_LIMIT_PUBLIC_PER_MINUTE` | `/api/open/*`, `/api/public/*`, `/api/create/*`, `/api/templates*`, `/api/portal/*`, plus the un-prefixed SEO/meta surface (`/robots.txt`, `/sitemap.xml`, `/welcome`, `/templates*`, `/open/*`, `/p/*`, `/create/*`, `/portal/*`, each with an optional `/:locale` prefix) | 120/minute |

Over-budget requests get **429** with a `Retry-After` header. Session reads
(`/api/auth/get-session`), `/files/*`, `/api/health`, `/api/openapi.json` and
`/api/meta/*` are deliberately *not* limited: session reads fire on every page
load, one page legitimately pulls dozens of files, health checks must never be
throttled, and the last two are registry listings rather than database reads.
Portal sign-up keeps its own tighter per-IP limit on top.

The SEO/meta surface (`routes/seo.ts`) is registered *without* the `/api`
prefix so Caddy can route it straight to the server, and shares this same
budget rather than a separate one — `/sitemap.xml` alone scans every
workspace's database on every hit, unauthenticated, making it the single most
expensive endpoint the server has.

Two settings decide whether any of this works in production:

- **`TRUST_PROXY`.** Behind a reverse proxy, every request arrives from the
  proxy's address unless the server is told to read `X-Forwarded-For`. Leave it
  unset there and all callers share one bucket — the limits then throttle your
  whole userbase together instead of the abuser. Set it to the number of proxy
  hops (`1` for Caddy on the same host) — each hop is trusted only from a
  private or loopback peer, so a caller that bypasses the proxy still cannot
  choose its address. A CDN is not a second hop for this purpose: it
  is on a public address, so it has to be listed (§Custom domains, "A CDN in
  front"). Do **not** set it to `true` on a directly
  exposed server: a caller could forge the header and mint a fresh bucket per
  request.
- **`REDIS_URL`.** Counters live in Redis when configured and in per-process
  memory otherwise. With several API instances and no Redis, a limit of 50/hour
  becomes 50/hour *per instance*, and every restart clears the count.

Quotas complement these: `MAX_APPS_PER_USER_PER_HOUR` (always on),
`MAX_ENTRIES_PER_WORKSPACE`, `MAX_APPS_PER_WORKSPACE`,
`MAX_STORAGE_MB_PER_WORKSPACE`.

## AI: whose key, and what it costs

### Who provides the key

Two ways a workspace gets AI, and the difference decides who pays:

- **The platform's key** — set `AI_PROVIDER` and `AI_MODEL` (plus `AI_API_KEY`,
  and `AI_BASE_URL` for an OpenAI-compatible endpoint). Every workspace then
  has working AI with nothing to configure, and **your** provider account is
  billed. This is what a hosted deployment wants: without it, each new user
  meets "paste an API key" before they have seen a single feature work.
- **The workspace's own** — a workspace admin configures a provider in
  settings. It always overrides the platform's, and that workspace's usage
  goes on their bill instead.

`GET /api/workspaces/:id/ai` reports which is in play as `source`, and the
settings screen says so rather than implying the workspace set it up. Clearing
a workspace's configuration falls back to the platform's, if there is one.

Leaving `AI_PROVIDER` unset is the pre-R3 behaviour and is the right choice for
a self-host where each workspace brings its own key.

### What it costs

Every completion is recorded in `ai_usage` (workspace, user, feature, model,
tokens, **cost**, and whose key paid) — including the workflow AI step, which
fires once per matching record write and is the easiest way to run up a bill
without noticing. Recording happens whether or not a budget is set, so an
operator has real numbers before choosing one; `GET
/api/admin/ai-usage?days=30` reports spend per workspace, most expensive first.

Cost is computed per call in **micro-cents** (1¢ = 1000 µ¢) from a price table
of µ¢ per million tokens, matched on a model-name *prefix* so a dated revision
(`claude-haiku-4-5-20251001`) still prices. `AI_PRICES` replaces the table
completely.

**Check the built-in prices before you charge anyone.** They exist so a fresh
deployment meters something, and a rate card compiled into a server goes stale
without anything looking wrong. The boot log says whether prices came from
`AI_PRICES` or the defaults. A model in neither costs `AI_PRICE_DEFAULT_*`,
which is zero by default — correct for a local Ollama or vLLM where a token
costs nothing, and wrong for anyone selling AI.

### Budgets

Three optional limits, all checked **before** the provider request (refusing
afterwards would already have spent the money), any one of which refuses with
**429** and a reason:

- `AI_MAX_SPEND_PER_DAY_PER_WORKSPACE` — money, in µ¢, per UTC day. The one to
  set when the platform's key is paying.
- `AI_CALLS_PER_HOUR_PER_USER` — bounds a runaway loop or a stuck retry
  quickly, while it is still cheap.
- `AI_TOKENS_PER_DAY_PER_WORKSPACE` — the older, blunter form of the spend cap:
  a token ceiling treats a cheap model's token and an expensive one's as the
  same thing, which is why the µ¢ cap exists. Still enforced, so nothing that
  relied on it breaks.

All default to off. Note that the *provider* is what charges you — these limits
bound usage, they cannot cap a bill already incurred, so set them alongside a
spend cap in the provider's own console. The server warns at boot if a platform
key is configured with no spend cap behind it, which is the combination that
costs real money by surprise.

## Monitoring

- Fastify logs JSON to stdout — ship with your platform's log collector.
- `GET /api/health` returns `{ok, version, sha}` — **liveness**, and the build
  identity the web app compares against to offer a reload. It touches nothing:
  a liveness probe that failed whenever Postgres blinked would get every
  instance restarted at once. `version` is read from the server's
  `package.json` at boot, so it is real under Docker too (it used to read an
  npm-only environment variable and say `dev` there).
- `GET /api/ready` is **readiness**: `200` when the control database answers
  (and Redis, if `REDIS_URL` is set), `503` otherwise — and `503` from the
  moment the process receives `SIGTERM`, so a balancer stops routing to an
  instance before it stops listening. `SHUTDOWN_DRAIN_MS` is how long it stays
  in that state before closing; leave it `0` with nothing probing, set it a
  little above your balancer's probe interval behind one. The body names
  which check failed, never the error. The compose stack's healthcheck uses
  this, and Caddy waits for it.
- `SENTRY_DSN` enables Sentry capture of unhandled errors.
- `OTEL_EXPORTER_OTLP_ENDPOINT` enables OpenTelemetry traces with automatic
  http/fastify/pg instrumentation.
- Unhandled 5xx responses are also recorded in the `error_log` table and shown
  in `/admin` (with a clear-all action). **Only errors an operator can act on**
  land there: a failure that is upstream or the client's is answered with its
  own status and kept out of the log, because a log filled with somebody else's
  outage is one nobody reads.

### Which status a failure gets

A route may throw an error carrying a `statusCode`, and the handler honours it
rather than flattening everything to 500. What that buys, in the cases that
occur:

| Situation | Answer | In the error log? |
| --- | --- | --- |
| A bug in this platform | `500 internal error` | **Yes** — this is what the log is for |
| The AI provider is unreachable (DNS, refused, no egress, wrong host) | `502`, naming the provider and host | No |
| The AI provider did not answer within 120s | `504`, naming the provider | No |
| The AI provider answered with an error, or with nothing usable | `502` | No |
| The object store failed | `502` | No |
| A multipart upload id no longer exists (parts expired or were aborted) | `409 this upload is no longer available — start it again` | No |

The AI cases matter most on a self-hosted deployment: a wrong `AI_API_KEY`, a
proxy with no egress, or a local model that is not running used to surface as
`internal error` to the person and as a row in the operator's error log — the
wrong answer in both directions.
- Delivery/audit trails inside the product: `email_log`, `webhooks_log`,
  `user_actions`, `entries_history`, `config_history`.

## Scaling

- **Multiple API instances:** set `REDIS_URL`. It backs four shared facilities
  at once: soft edit locks **and field-level edit locks**, the rate-limit
  counters (portal sign-up, per-user app creation), scheduler dedup, and — since
  B45 — the **realtime event fan-out**, one pub/sub channel over which every
  instance's websockets hear every instance's events. Without it each process
  keeps its own counters, so a per-hour limit becomes "per hour, per instance" —
  the case an abuser exploits — and realtime becomes per-instance too: the locks
  would still be shared and correct, but the *notifications* about them would
  not cross, so a colleague on another instance would see a lock chip appear
  only on the client's 25-second safety poll. Two things remain genuinely
  per-instance: **WS presence counts** (the online-members dots aggregate local
  sockets only) and the **Yjs collaboration rooms** for rich text — pin
  collaborative rich-text editing to one instance, or accept per-instance rooms.
  Postgres does the rest.
- **Data-plane growth:** any workspace can move to its own Postgres — insert its
  URL in `workspace_databases.database_url`, run migrations against the new DB
  (`pnpm db:migrate` — it follows the routing table), copy the workspace's rows across. Since M61 the record
  data is **one table per object type**, not one shared table: copy every
  `ent_<typeId>` in the workspace's schema (list them with
  `SELECT tablename FROM pg_tables WHERE schemaname = '<ws schema>' AND
  tablename LIKE 'ent\_%'`) alongside `types`, `applications`, `perspectives`,
  `dashboards`, `workflows`, `entry_votes`, `entries_history` and
  `webhooks_log`. A copy that names a single `entries` table is copying a table
  that was dropped by migration 0031 and will silently move no records — see
  [DESIGN-STORAGE.md](DESIGN-STORAGE.md) §3.
- **Quotas:** `MAX_ENTRIES_PER_WORKSPACE`, `MAX_APPS_PER_WORKSPACE` and
  `MAX_CUSTOM_DOMAINS_PER_WORKSPACE` guard runaway workspaces on shared
  infrastructure. Each accepts a per-workspace override in
  `workspaces.settings` (`quotaEntries` / `quotaApps` / `quotaCustomDomains`),
  so a single customer can be raised without changing the deployment default.
  The domain limit counts claims whether or not they are proved, is checked
  only when a domain is claimed, and never takes an existing domain away. Creating apps
  additionally requires the `workspace.createApp` capability (admin by default;
  grantable to members through a custom role).
- **Plans:** `PLAN_LIMITS` is a JSON table of plan → limits, matched against
  `workspaces.settings.plan` (case-insensitively). It sits **between** the
  per-workspace override and the deployment default: an override still wins,
  because support raised that ceiling deliberately and a plan change must not
  undo it. Entries, apps, storage, custom domains (`customDomains`), the
  daily AI spend (`aiSpendPerDay`, in micro-cents like
  `AI_MAX_SPEND_PER_DAY_PER_WORKSPACE`) and the workspaces a user may own
  (`maxWorkspacesPerUser`) can all be set this way; `0` means
  unlimited, as everywhere else. The last is per *user*, so it is read from
  the plans of the workspaces the user already owns, most generous first. A
  workspace on no plan, or on a plan the table does not list, sees the
  deployment defaults — so leaving `PLAN_LIMITS` unset is exactly the
  behaviour that existed before it. Settings are cached for 30 s per process;
  the admin plan change forgets the workspace at once on the instance that
  made it, and the others catch up within the half minute. A hosted build
  with real subscriptions registers an entitlements provider through the
  commercial hook instead, which is consulted first and can answer from its
  own state; billing itself is not in this repo.
- **Plan features:** two existing features can be withheld by plan — claiming
  a custom domain (`customDomain`) and switching an app's attribution off
  (`whiteLabel`). Neither is gated until some plan in `PLAN_LIMITS` names it
  (or a provider answers with a feature list), so a self-host keeps both;
  once one plan names it, workspaces on plans that do not — and on no plan —
  are refused. Only claiming and switching on are refused: a domain already
  serving keeps serving after a downgrade.
- **Commerce that went missing:** the first boot with a commercial module
  that gates marketplace installs writes a `platform_flags` row
  (`commerce.installGate`). A later boot *without* the module — the
  `SIMITLESS_COMMERCIAL_SERVER` forgotten in a redeploy — no longer hands every
  paid listing out free: it boots, refuses every marketplace install with
  `503`, and `/admin`'s readiness screen says why. If retiring the commercial
  build is deliberate, delete that row.
- **App-creation abuse:** three layers guard it — a per-user hourly *rate* limit
  (`MAX_APPS_PER_USER_PER_HOUR`, on by default) that bounds a stolen session or
  runaway script, a per-user total in the workspace (`MAX_APPS_PER_USER`), and
  the workspace total. The rate limit is the one that matters against a
  compromised account: a bot can exhaust a generous *total* in seconds, whereas
  a legitimate user reaches it only over months.

## History & audit trails

Two independent, hash-chained trails, both stored in the data plane:

| Trail | Covers | Restore | Chain scope |
| --- | --- | --- | --- |
| `entries_history` | every record write (before-image) | any version, per record | per workspace |
| `config_history` | every configuration change (after-image snapshot of the app's portable definition) | any version, per app | per app |

Configuration history answers "what did this app look like on 3 March, who
changed it, and can I roll it back?" — questions the `user_actions` activity log
alone could not. Each row stores the whole definition plus its canonical digest
(the same function as the M41 attestation), and is de-duplicated by digest, so a
write that does not actually change the configuration records no version.

**Restore semantics** (`POST …/config-history/:versionId/restore`, admin):
ids are preserved rather than remapped — stored values are keyed by each
field's storage key, which is issued once per field id and never reused, so a
restore that minted new ids would hand every field a fresh key and orphan every
value written under the old one. Tables added since
the snapshot are removed; if any of them still holds records the call returns
**409** with the affected tables, and only `?force=true` proceeds (deleting
those records with them). Perspectives are deliberately **not** restored: they
are user-owned saved views, and rolling back a schema should not delete a
colleague's view. A restore is itself recorded as a new version, so the trail
stays append-only and a restore can be rolled back in turn.

The M41 audit bundle now carries both chains (`historyChain` and `configChain`),
so an auditor gets the record trail and the configuration trail together.

## Self-hosted AI (data sovereignty)

The AI features (M35–M38: build-with-AI, ask-your-data, NL→formula, workflow AI
steps) call whatever provider a workspace configures — there is no platform-wide
key and no call home. Two provider kinds exist, set per workspace in the
workspace settings (admin+), stored under `workspaces.settings.ai`:

| Field | Meaning |
| --- | --- |
| `provider` | `anthropic` or `openai-compatible` |
| `baseUrl` | for `openai-compatible`: the base URL **up to and including `/v1`** |
| `model` | the model name the endpoint expects |
| `apiKey` | write-only, never echoed back, **encrypted at rest** with `CREDENTIALS_SECRET` (same scheme as app-SMTP passwords); **optional** — omit it for a local server that needs no auth |

The key is stored in `workspaces.settings.ai` encrypted with the same
AES-256-GCM scheme as app-SMTP passwords and workspace credentials, so
`CREDENTIALS_SECRET` guards it too — set it explicitly, or rotating
`BETTER_AUTH_SECRET` will orphan the stored key (the config then reads as
"no key" and the assistant asks you to re-enter it). Keys saved before this
was added are plaintext until the next save re-encrypts them.

**For full sovereignty, point `openai-compatible` at a model you host.** Nothing
then leaves the instance: the records sent as context, the prompts and the
completions all stay inside your network. Open-weight **Mistral** models are a
natural fit here (EU-origin, Apache-2.0 for the open-weight line).

```
# Ollama — simplest; good for dev and small deployments
ollama pull mistral
ollama serve                     # exposes an OpenAI-compatible API

# workspace AI settings:
#   provider = openai-compatible
#   baseUrl  = http://localhost:11434/v1     (or http://ollama:11434/v1 in compose)
#   model    = mistral
#   apiKey   = (leave empty)
```

**A workspace's `baseUrl` may not point at a private address unless you say
so.** It is typed by a workspace admin, and on a shared host that would let
any of them have the server POST to cloud metadata or an internal service. So
by default a workspace `baseUrl` (and an app's SMTP host) must resolve to a
public address — checked when it is saved and again, at connect time, on every
call — and the provider's error bodies go to the server log rather than back
to the caller. Two ways to run the local model above:

- set it as the **platform** provider (`AI_PROVIDER=openai-compatible`,
  `AI_BASE_URL=http://ollama:11434/v1`, `AI_MODEL=mistral`) — the operator's
  own endpoints are trusted, and every workspace gets it with nothing to
  configure; or
- on a single-tenant install where the workspace admins *are* the operator,
  set `ALLOW_PRIVATE_TENANT_ENDPOINTS=true` and configure it per workspace as
  shown. The same switch lets an app's SMTP settings use a private relay on
  any port (otherwise: public hosts, ports 25/465/587/2525).

For production, prefer **vLLM** (or HF TGI) on a GPU host — same
`openai-compatible` settings, just a different `baseUrl`. Notes:

- **Size the model to the hardware.** A 7B-class model runs on a modest GPU (or
  CPU, slowly); the large mixture-of-experts models want serious VRAM.
- **Check the licence of the specific model.** The open-weight Apache-2.0
  Mistral line is free to self-host in production; some newer flagship or
  specialised models are research-licensed or API-only. Verify before shipping.
- **Reachability:** the server makes the outbound call, so `baseUrl` must be
  reachable from the API container — use the compose service name, not
  `localhost`, when the model runs in a sibling container.
- **Hosted EU alternative:** using Mistral's own hosted API keeps data in the EU
  (helpful for GDPR/residency) but is *not* the same as never leaving your
  infrastructure. Self-host the weights when strict sovereignty is the goal.

### Update check (B151)

Off by default. With `UPDATE_CHECK=true`, each server fetches
`UPDATE_CHECK_URL` (default `https://simitless.org/latest.json`) a minute
after it starts and then once a day at a random time, and `/admin` shows the
running version beside the latest release: its date, whether it or a release
since yours fixed a security issue, and a link to its notes. Off, `/admin`
shows the running version, says the check is off, and links the releases
page; nothing is scheduled and nothing is sent.

**What is sent.** One `GET`, with `User-Agent: Simitless/<version>`. No
instance id, no hostname, no counts, no cookie. Like any request, it shows
the server's address to the host it reaches.

**What simitless.org keeps.** For each day and each version, the number of
distinct addresses that asked, decided by a hash whose salt changes daily and
is deleted with that day's hashes. No address is stored. Instances behind one
address count once, and an instance whose address changes during a day counts
twice: the figure is an approximation.

**The answer** is JSON: `{version, date, security, lastSecurity, notes}`.
A fork that publishes its own releases can serve the same shape, even as a
static file, and point `UPDATE_CHECK_URL` at it. An answer that does not
parse, or a notes link that is not http(s), is shown as a failed check and
never trusted. A failed check is retried the next day.

Each server checks for itself and keeps its answer in memory. Behind a load
balancer, two servers count as one instance if they share an address.

### Schema telemetry (M37 phase 0)

**Off by default, and it needs two gates open**: `SCHEMA_TELEMETRY` on the
deployment, and `settings.schemaTelemetry` on the workspace (via
`PATCH /api/workspaces/:id`, or the **Research & improvement** section of
workspace settings, admin-only). An operator turning collection on does not opt
their customers in, and a workspace saying yes on a deployment that collects
nothing changes nothing.

**Where the answer is asked for.** `SCHEMA_TELEMETRY` on makes
`GET /api/meta/terms` report `schemaTelemetry: true`, which is what puts a
second, **optional** checkbox on the signup form — separate from the required
terms box, because research consent cannot be a condition of having an account.
The answer is stored on the *user* (`users.schema_telemetry`, with
`schema_telemetry_at`), which is a default rather than an authority: it seeds
`settings.schemaTelemetry` on workspaces created afterwards and never touches
one that already exists. `null` there means never asked, which is a different
fact from a decline and the reason the column is nullable — a deployment that
turns collection on later can tell who still needs the question. The account
screen shows the same toggle for changing the answer.

**Withdrawal takes back what was given.** Setting `settings.schemaTelemetry`
to `false` deletes that workspace's rows as well as stopping the next one.
Consent that can only be withdrawn going forward is a subscription, not a
consent — and the corpus key is recomputable precisely so this is answerable.

**Nothing leaves the instance.** Rows land in this deployment's own control
database; the platform calls home nowhere, on any setting.

What is recorded is *structure*: which field kinds a table already had, what
the assistant suggested, and whether somebody took it. Never record data,
never config **values** (only which keys were set — a default value or a
filter can quote a real customer), never ids, never a user id. The
canonicalisation in `modules/ai/canonical.ts` enforces it on the way in, and
its tests are where the promise is asserted rather than described.

Rows carry an HMAC of the workspace id, which makes them **pseudonymous, not
anonymous** — an operator holding `CREDENTIALS_SECRET` can recompute the key.
That is deliberate: a deletion request has to be serviceable. Purging a
workspace deletes its rows automatically. Rotating the secret unlinks the
history rather than corrupting it — old rows stay valid as structure, and a
later deletion request cannot reach them. Say so if anybody asks.

- `GET /api/admin/telemetry/schema` — how much corpus exists, by outcome and
  feature. This is the phase-1 gate: "weeks of real usage" is a number you
  read here.
- `GET /api/admin/telemetry/schema/export?since=&limit=` — NDJSON, one object
  per line, no identifiers of any kind.

### Two tiers: a cheap model for the free tier

`AI_FREE_PROVIDER` / `AI_FREE_MODEL` / `AI_FREE_BASE_URL` / `AI_FREE_API_KEY`
configure a **second, cheaper provider**. A workspace whose
`workspaces.settings.plan` is not listed in `AI_PAID_PLANS` — including every
workspace that has no plan — is served by it.

Resolution, most specific first:

1. **the workspace's own configuration**, always. BYO-key is not a tier: a
   workspace paying its own provider is never rerouted to ours;
2. **the free provider**, when configured and the plan is not a paying one;
3. **the standard platform provider** otherwise.

`AI_FREE_MODEL` unset disables the whole mechanism, which is exactly the
behaviour that existed before it: one provider for everybody.

This repo knows nothing about subscriptions — billing lives in the commercial
build (ARCHITECTURE.md). A plan is just a string somebody else writes into
`workspaces.settings.plan`; the open platform's only question is whether that
string is on a list. `PATCH /api/admin/workspaces/:id/quota` takes `plan` so an
operator can set it without a commercial build at all. **Anything unrecognised
is free**, which is the safe direction for a typo: the cheap model, never the
expensive one.

`GET /api/workspaces/:id/ai` reports `source: "platform-free"` so the UI can
say which model is answering — a person should know that *before* judging the
answer, and it is where an upgrade prompt belongs. The operator's endpoint and
whether they hold a key stay redacted on both platform tiers.

**Over budget, a paid workspace lands on the free model rather than being
refused** (COMMERCIAL.md §3.1). Deliberately narrow: only for a *spend*
refusal, never for the per-user rate limit (that one bounds a stolen session,
and serving it more cheaply would defeat it), never for a workspace on its own
key, and never onto the same model that blew the budget. Usage is recorded with
`billed_to = 'platform-free'`, which is how you tell how much of a month's
spend was the expensive model.

Every AI response also carries `tier` and `degraded`, and the UI says so under
the answer — "answered by the free model" as a steady state, or "today's
allowance is used up, this came from the free model" when *this* call fell
back. Two different sentences on purpose: one is a fact about the plan, the
other is a change worth an upgrade prompt. Nothing is shown on a paid tier or
a workspace's own key, because a note under every answer is noise.

### Capacity: the queue in front of your own model

**Set `AI_MAX_CONCURRENCY` whenever the model is yours.** This is the one
operational difference between a hosted API and a box you rent, and it is not a
small one: against an API, concurrency is the provider's problem and they scale.
An inference server does not. A machine that serves four completions
comfortably, given forty, serves all forty *badly* — every one crawls, none
finishes, and the requests time out in a heap while the accelerator thrashes.
Inference degrades under overload in a way web servers do not.

With it set, overload becomes a queue instead, which is a wait somebody can be
told about rather than a failure. Two bounds keep the queue from becoming a
pile: `AI_QUEUE_MAX_WAIT_MS` (how long any one caller waits) and
`AI_QUEUE_MAX_DEPTH` (how many may wait at all). Past either, the call is
refused with **503 and a `Retry-After`** — distinguishable from the 429 a
budget refusal produces, so a client can back off rather than give up.

Pick the number by measurement, not by core count: run the model, push
concurrent completions at it, and take the highest number where per-request
latency is still acceptable. For a 7–8B model on one mid-range GPU that is
usually 2–8; on CPU it is often 1–2.

`0` (the default) leaves the queue inert, which is correct for a hosted API and
for every self-hoster on their own key — nobody pays for machinery they are not
using.

**This is also the mechanism behind a free tier that costs almost nothing.** A
box you already rent has a marginal cost per completion of approximately zero,
so a free tier served from it is bounded by capacity rather than by spend —
which is a queue, not an invoice. See COMMERCIAL.md §2.1.

## Time zones (B35)

A `datetime` is stored as a **UTC instant** and rendered on whichever clock the
reader is on. Nothing here needs configuring for that to work — but there is
one deploy-time decision, and it is one-way.

### The `0033` datetime migration

Before B35 the platform stored the wall clock somebody typed, with no zone
attached. Migration `0033_datetime_utc_instants.sql` converts those values into
instants, and to do that it has to decide **which zone they were typed in** —
information that was never recorded. That decision is yours:

```sql
ALTER DATABASE <data-db> SET simitless.legacy_datetime_zone = 'Europe/Paris';
```

Set it **before** running `pnpm --filter @simitless/server db:migrate`.

- **Leave it unset** and the assumed zone is `UTC`, which keeps every stored
  value naming the clock reading it named before. That is the identity
  transform: nothing moves, and dates entered by people in other zones stay as
  wrong as they already were — but no *correct* data is broken.
- **Set it** to the zone your users were actually in, if you know it. For a
  single-country deployment this is the reading that makes historical data
  right.

Get it wrong and the result is indistinguishable from correct data afterwards —
there is no marker saying a value was converted, because a converted value is
just a normal value. If you do not know, leave it unset.

The migration is safe to re-run: it only matches the old naive shape, so a
converted value is invisible to it. It never touches `date` or `time` fields,
which have no zone by nature.

### Which zone a query is asked in (P2)

A stored `datetime` is an instant, so "entries on 2026-08-04" needs to know
whose 4th. The chain, resolved once in `modules/requestZone.ts`:

1. the field's **pinned zone**, if the column has one;
2. the **`X-Time-Zone` header** the web client sends on every request;
3. **`workspaces.settings.defaultZone`**, the workspace's own zone. A
   workspace made in a browser starts with its maker's (B107); an owner
   changes it under **Workspace settings → Profile → Time zone**, or with
   `PATCH /api/workspaces/:id {"defaultZone": "Europe/Paris"}`. One made
   through the API with no `X-Time-Zone` has none until somebody sets it;
4. **UTC**.

The same chain decides whose "today" a date field's default is when the
server fills it in (B107): the request's zone if it names one, else the
workspace's, else UTC. Workflows and connector syncs have no request and
start at step 3.

It also decides how a **wall clock with no zone of its own** is read when it
is written (B110, #391): `2026-08-04T14:00` sent through the API, or a cell
in an imported file, means the writer's 14:00. That is the field's pinned
zone if it has one, else the request's `X-Time-Zone`, else the workspace's,
else UTC. A value that names its zone (`Z`, `+02:00`) is kept as it is. A
client that wants to be exact sends one. Before #391 such a value was read
as UTC, which put every wall clock sent from Vancouver seven hours early.

**Saved rules do not follow the header.** A portal access rule or a published
perspective's filters are the maker's rule, not the viewer's question, and the
viewer controls the header — so those resolve through `resolveScopeZone`,
which reads the workspace default and cannot see the request at all. Without
that split, a rule like "only records dated before today" could be widened by
a request claiming a far-eastern zone.

Per-user: a reader can persist their own zone (`users.display_prefs.zone`) via
the ☆ on the 🌐 switcher. Unset means "follow this device", which is not the
same as storing today's zone — someone who travels should travel with the app.

The same chain answers **grouping**: a dashboard grouped by a `datetime`
buckets into calendar days (or months, or years — per widget) read in that
zone, so a chart of the same rows splits differently for a reader in Paris and
one in New York. And an **event span** is filtered by *overlap*, so "what is on
Tuesday" includes a workshop that merely runs through it.

### Which zone the server renders in

For anything with no reader to ask — a CSV or JSON export, the PDF sheet, a
record email, a rendered document, a record's label — the server uses the
field's **pinned zone** if it has one, otherwise **the workspace's zone**, and
UTC only for a workspace that has none (B110, B124). Never the host's `TZ`: a
server's own zone is a deployment accident, and letting it decide would make
the same export mean different things on two machines running the same build.
And never the requester's: an export is a file that is passed on, so two
people downloading the same table get the same file.

Renderings carry their offset (`2026-08-04 05:00 -07:00`), and their seconds
and milliseconds when the value has them, so they are unambiguous and an
export imports back to the same values; a period is written
`start → end (every 1 weekly)` and reads back with its rule.

## Display & accessibility preferences (B34)

`users.display_prefs` holds four more keys beside the zone, all editable from
**Account → Display & accessibility**, all defaulting to "auto":

| key | values | what "auto" means |
| --- | --- | --- |
| `dateOrder` | `dmy` `mdy` `ymd` | the reader's locale decides |
| `dateMonth` | `numeric` `written` | the reader's locale decides |
| `contrast` | `more` | follow the device's `prefers-contrast` |
| `textSize` | `large` `larger` | follow the browser's own font size |

**They follow the account, not the device** — unlike light/dark, which stays
in `localStorage`. Contrast and text size are what somebody needs in order to
read the screen, and that need travels with the person rather than the laptop.

**Support note: the setting is not lost, it is mirrored.** Each applied value
is also written to `localStorage` under `simitless.displayPrefs` and re-applied
before React mounts, so the first frame after a reload is already correct
rather than flashing small, low-contrast text at exactly the reader who cannot
read it. The account is the source of truth and overwrites the mirror as soon
as it lands; clearing site data only costs one frame on the next load.

**Writes merge.** `POST /api/me/prefs` merges `displayPrefs` into what is
stored, so a client updating one key cannot erase the zone. The consequence is
that omitting a key does **not** clear it — returning a setting to "auto" sends
an explicit `null`, and the route then drops the key rather than storing the
string `"auto"`.

`textSize` scales the root font size by a percentage of the browser's own
default, so it composes with a raised browser font rather than replacing it,
and browser zoom is untouched by both. If a UI element ever fails to grow with
it, the cause is a hard-coded pixel size: everything in the app is expected to
be `rem` (see `remSize` in `apps/web/src/units.ts` for the sizes set from JS).

## Backups

Two Postgres databases (plus any dedicated data-plane DBs) and the uploads:

```bash
pg_dump "$CONTROL_DATABASE_URL" | gzip > control-$(date +%F).sql.gz
pg_dump "$DATA_DATABASE_URL"    | gzip > data-$(date +%F).sql.gz
# local driver only:
tar czf uploads-$(date +%F).tar.gz "$UPLOADS_DIR"
```

Restore order: control DB → data DB(s) → uploads. Migrations are idempotent and
recorded in a `_migrations` table per schema. The server applies the
control-plane ones at boot; workspace schemas are migrated by the deploy step
(`pnpm db:migrate`, the `migrate` service in `docker-compose.prod.yml`) — run
it after a restore from an older dump, before the server takes traffic.

### Application-level snapshots (built in)

Independent of the database dumps above, the platform can snapshot each
workspace's *content* — every app's portable definition plus all entry rows
(data, translations, lineage) and a manifest of referenced upload files — as
one zip per workspace, stored under `BACKUPS_DIR` (or `backups/` keys on S3).

- **Schedule**: set `BACKUP_KEEP_DAILY` (and optionally `BACKUP_KEEP_WEEKLY`)
  to arm the nightly sweep; rotation deletes what the policy no longer keeps.
- **Manual**: workspace admins have a "Back up now" button in workspace
  settings (`POST /api/workspaces/:id/backups`), plus archive download.
- **Restore**: from the same screen, any app inside a snapshot can be
  restored **as a new app** — never in place. All ids (types, perspectives,
  dashboards, workflows, *and entries*) are remapped, so relation values,
  formulas and templates follow, and the copy can coexist with the original.
- **Files**: archives do not copy uploads (they already live in durable
  storage and restores land in the same workspace, so stored URLs keep
  resolving); the manifest's `files` list names what to archive alongside
  if you want a fully self-contained copy.
- **Visibility**: `/admin` shows last-backup time and status per workspace;
  failed attempts are kept as catalog rows with the error message.

## The database role

`docker-compose.prod.yml` connects as `simitless`, which the Postgres image
creates as its bootstrap **superuser**. That is convenient and more than the
application needs. What it does need, measured against the migrations and
provisioning code:

- **ownership of the control and data databases** — provisioning a workspace
  is `CREATE SCHEMA` plus the tables in it, and migrations alter them;
- nothing else. No migration creates an extension (`pg_trgm` is *used* when a
  superuser has installed it, and skipped when not), and the server never
  creates databases — a dedicated workspace database is created by you and
  entered in `workspace_databases`.

So for a **new** deployment outside the compose file, create the databases
owned by an ordinary role and point both URLs at it:

```sql
CREATE ROLE simitless_app LOGIN PASSWORD '…' NOSUPERUSER NOCREATEDB NOCREATEROLE;
CREATE DATABASE simitless_control OWNER simitless_app;
CREATE DATABASE simitless_data OWNER simitless_app;
-- optional, as the superuser, in each data database: CREATE EXTENSION pg_trgm;
```

The compose file does not do this for you, deliberately, for now: an init
script runs only on an empty volume, so it would split deployments into two
shapes by install date; and moving an *existing* one is not a one-liner —
`REASSIGN OWNED BY` refuses the bootstrap role, so every schema and table in
every workspace has to be re-owned individually. That migration deserves its
own tested script rather than a paragraph.

## Admin

Add your account's email to `ADMIN_EMAILS` (comma-separated) and open `/admin`
in the web app. Platform admin is deployment-level: it is **not** a workspace
role, and it spans every workspace and data plane.

The address must also be **verified** on the account. Sign-up is open and does
not demand verification, so listing alone meant the first person to register a
listed address was the admin. Follow the verification email, or — without SMTP
— prove it from the server with `pnpm --filter @simitless/server admin:verify
you@example.com` (in the compose stack: `docker compose -f
docker-compose.prod.yml exec server pnpm admin:verify you@example.com`). It asks
for the account's password, and discards the account's sessions, API tokens,
passkeys and two-factor enrolment, since anything enrolled before the address
was proved may not have been the operator's.

The screens:

- **Overview** — totals (users, workspaces, apps, entries, emails), the
  effective ops configuration (storage/locks/monitoring drivers, quota), and a
  90-day trend from the daily stats snapshot.
- **Ops** — the server error log (with clear-all) and the webhook-call log
  across every data plane (with clear-all).
- **Management** — every account (with workspace counts, verification and
  dormancy state) with force-delete and an `undeletable` toggle that exempts an
  account from the dormancy sweep; every workspace with member and entry counts,
  **last backup time and status**, a per-workspace entry-quota override, and
  force-delete (a full purge).

| Endpoint | Purpose |
| --- | --- |
| `GET /api/admin/stats` · `/stats/history` | totals; 90-day daily history |
| `GET /api/admin/activity` · `/emails` | `user_actions` feed; `email_log` |
| `GET`/`DELETE /api/admin/errors` | server error log |
| `GET`/`DELETE /api/admin/webhook-logs` | webhook calls, all data planes |
| `GET /api/admin/users` · `PATCH /users/:id/protect` · `DELETE /users/:id` | accounts |
| `GET /api/admin/workspaces` · `PATCH /workspaces/:id/quota` · `DELETE /workspaces/:id` | workspaces |
| `POST /api/admin/broadcast` | email every user, honouring the product opt-out |

`POST /api/admin/broadcast` and `GET /api/admin/stats/history` have no UI — they
are API-only.

## Custom domains (M49)

A workspace admin can point one of their own hostnames at **one application**
or at **the whole workspace** (B109). Both are managed in **Workspace settings
→ Custom domains**, which lists every domain of the workspace and what it
opens; **App settings → Custom domains** lists and adds the ones for that app.

1. **Claim** the domain — the platform issues a challenge token.
2. **Prove control** either way:
   - DNS: a `TXT` record at `_simitless-challenge.<domain>` holding the token, or
   - HTTP: serve the token as plain text at
     `http://<domain>/.well-known/simitless-domain-challenge`.
3. **Verify** — the server checks both methods and marks the domain
   verified. It then asks the name itself whether this deployment answers on
   it, and the screen says **live** or **not pointing here yet** (B128,
   below).

Once verified, `GET /api/public/domain` resolves the request `Host` (or a
`?host=` query) to `{ workspaceId, appId, publicPage }`. `appId` is `null` for
a domain that is the workspace's; `publicPage` is `"open"`, `"portal"` or
`null`, the page of that app somebody outside the workspace may see. Only
**verified** domains resolve.

**What a visitor gets at `/` on that host** (B109; the web app asks the
resolver at `/`, and at an address only a custom domain could have):

| Who | Domain is an app's | Domain is the workspace's |
| --- | --- | --- |
| In the workspace | the app | the workspace |
| Not in it, app is open or has a portal | the open app, else the portal | n/a |
| Signed out, nothing public | the sign-in form | the sign-in form |
| Signed in, not in it, nothing public | the app's address, which shows "we can't find that page, or you may not have access to it" | the same, for the workspace |

Every address of the platform's own host also works on a custom host: a link
to a record, a published view or a create link is unchanged. What a custom
host adds is a shorter spelling of the addresses inside what it names (B121,
B122), which the web app shows in the address bar and reads back:

| Domain is | Address on the platform's host | On the domain |
| --- | --- | --- |
| the workspace's | `/w/acme/a/crm/t/customers` | `/a/crm/t/customers` |
| the workspace's | `/open/acme/crm` | `/open/crm` |
| an app's | `/w/acme/a/crm/t/customers` | `/t/customers` |
| an app's | `/open/acme/crm`, `/portal/acme/crm` | `/open`, `/portal` |

Until B109 nothing asked the resolver, and `/` was the list of your
workspaces on every host; an earlier version of this section said the open
page and the portal used it, which they did not.

### Serving a custom domain (B111)

The stack this repository ships serves verified custom domains by itself.
`docker/caddy/Caddyfile` has two sites with one body: the platform's own
address, and a catch-all for every other host whose certificate is obtained
the first time somebody connects.

Before Caddy orders a certificate it asks the server,
`GET /api/public/domain?domain=<host>`, on the internal network. The answer is
200 only for a **verified** domain, so pointing a name here is not enough to
have a certificate ordered for it. That question is exempt from the public
rate limit when it arrives from inside with no `X-Forwarded-For`
(`modules/proxyAsk.ts`): all of Caddy's questions come from one address, and
would otherwise share one visitor's allowance across every custom domain.

**What the customer puts in DNS.**

| Their name | Record |
| --- | --- |
| A subdomain, `apps.acme.com` | `CNAME` to the name you give them (below) |
| A bare domain, `acme.com` | `A` (and `AAAA`) to the server's address, or `ALIAS`/`ANAME` where their DNS host offers it. A `CNAME` is not allowed at the top of a zone. |
| Proof of control | `TXT` at `_simitless-challenge.<domain>`, **left in place** |

The `TXT` record has to stay: the domain is re-checked every day (below).
The other way to prove control, a file at
`/.well-known/simitless-domain-challenge`, works only **before** the name
points here, because afterwards that path is this platform's and it does not
serve a customer's token. That is deliberate. If it did, anybody could claim
a name that already points here, and pass.

**What you give them to point at.** If visitors reach your platform's own name
directly, that name. If your own name goes through a CDN, see the next
section: it must be a different one.

The app tells them (B119). The custom domains screen shows each domain's
`CNAME` to this name, what to do for a bare domain, and that the `TXT` record
has to stay. The name is `CUSTOM_DOMAIN_TARGET`, and unset it is the host of
`WEB_URL`, which is right for the first case. **Set it for the second**, or
the screen sends your customers to the name behind the CDN.

**Rate limits.** Certificates come from a public authority that limits how
many it issues per registered domain and per account
(<https://letsencrypt.org/docs/rate-limits/>), and Caddy itself makes at most
10 attempts per account every 10 seconds. One customer adding one name is
nowhere near either. A workspace adding hundreds is, which is the reason a
workspace may claim ten unless you say otherwise
(`MAX_CUSTOM_DOMAINS_PER_WORKSPACE`, B117). The "Quotas" note under
§Scaling says how to raise it for one workspace.

**Check a change to the Caddyfile before deploying it.** Nothing in the test
suite runs Caddy:

```sh
docker run --rm -e DOMAIN=localhost \
  -v "$PWD/docker/caddy/Caddyfile:/etc/caddy/Caddyfile:ro" \
  caddy:2-alpine caddy validate --config /etc/caddy/Caddyfile
```

It ends with `Valid configuration`. Run it from the repository root: if the
path is wrong Docker creates an empty directory there and fails with "mount a
directory onto a file". Where bind mounts are awkward (Docker Desktop on
Windows), pipe the file in instead:

```sh
docker run --rm -i -e DOMAIN=localhost caddy:2-alpine \
  sh -c 'cat > /tmp/Caddyfile && caddy validate --config /tmp/Caddyfile --adapter caddyfile' \
  < docker/caddy/Caddyfile
```

`caddyfile.test.ts` reads the file as text and pins what the design rests on
(one body for both sites, the question asked before a certificate, no
forwarded address believed by default). It cannot tell whether a directive is
spelled the way your Caddy wants.

**Another proxy instead of Caddy** needs the same three things: forward the
original `Host`; send `/api/*`, `/ws`, `/files/*`, `/robots.txt` and
`/sitemap.xml` to the server and the rest to the web container, as the
Caddyfile does; and get certificates only for names the resolver says yes to.
An earlier version of this section gave a Caddy recipe that sent every request
to the API. The API does not serve the web app, so that recipe served no page.

**"Live", and what it is checked against (B128).** Verified means the name
is the customer's. Whether it opens anything is a second fact: after the
ownership check passes, on **Re-check** and in the nightly sweep, the server
requests `https://<domain>/api/public/domain/reach` and expects a value only
this deployment can produce (an HMAC of the name under `BETTER_AUTH_SECRET`).
The answer is shown on the domains screen and stored in
`custom_domains.reach_checked_at` / `reach_error`. It never changes
`verified_at`: a name that is proved and not yet pointed is a job half done,
not a claim to withdraw.

Three things to know when a domain that works is shown as not pointing here:

- **The first check of a new name can fail and the second pass.** The first
  HTTPS request to a name is what makes Caddy order its certificate, and the
  check waits twelve seconds.
- **The server must be able to reach its own public address.** The check
  leaves the server and comes back in through the proxy. Where the network
  does not allow that (no hairpin NAT), or the name resolves to a private
  address from where the server sits, every domain reads as "not pointing
  here" while working for everybody else. The label is the only thing
  affected.
- **A proxy of your own must send `/api/*` to the server with the visitor's
  `Host`**, which it already must for everything else.

The nightly sweep makes one such request a second, so that a deployment with
many domains does not run into its own `RATE_LIMIT_PUBLIC_PER_MINUTE`.

**What a crawler is told on a customer's domain (B122).** The server answers
`/robots.txt`, `/sitemap.xml` and the link previews for whichever host the
request names, so it has to receive the visitor's `Host` unchanged:

- `robots.txt` on `crm.acme.com` points at `crm.acme.com/sitemap.xml`.
- That sitemap lists the open apps the domain is a name for, at the address
  they have there (`crm.acme.com/open` on an app's domain,
  `apps.acme.com/open/crm` on a workspace's), and nothing else. The
  platform's own sitemap is unchanged and is served on the platform's host
  only.
- A link-preview crawler on those short addresses is sent to the server by
  the Caddyfile's `@linkbots` matcher, which names `/open` and `/portal` on
  their own as well as `/open/*` and `/portal/*`. A proxy of your own needs
  the same, or a pasted `crm.acme.com/open` previews as a blank card.
- The canonical link on a custom domain is that domain's address. The same
  app is still reachable on the platform's host, where the canonical link is
  the platform's; a search engine is given two addresses for one page and
  chooses. Nothing yet points the platform's copy at the customer's domain.

### A CDN in front (Cloudflare and others)

Two things change, and both are easy to get wrong.

**1. Customers' domains cannot go through your CDN.** A customer's `CNAME` to
a name that *your* Cloudflare zone proxies is refused by Cloudflare unless you
buy its custom-hostnames product; and Caddy cannot get a certificate for a
name whose traffic it never sees. So give customers a second name that is
**DNS-only** (grey cloud) and resolves straight to the server, for example
`domains.example.com`, and keep the CDN for your own name. Nobody visits
`domains.example.com` itself; it is only something to point at. Put it in
`CUSTOM_DOMAIN_TARGET`, so the app tells customers that name and not yours. This is from
how Cloudflare documents its behaviour, not from a test against a live zone.

That gives the deployment two ways in: your own name through the CDN, and
customers' names direct.

**2. The client address.** Every per-IP limit and every sign-in signal uses
the address the server believes a request came from. Through a CDN that
address is in a header the CDN wrote, and two settings decide whether it is
believed:

```sh
# .env — the CDN's published ranges (https://www.cloudflare.com/ips/ for
# Cloudflare). Space-separated for Caddy, comma-separated for the server,
# and the server's list also names the Docker network Caddy is on.
TRUSTED_PROXIES=198.51.100.0/24 2001:db8::/32
TRUST_PROXY=172.16.0.0/12,198.51.100.0/24,2001:db8::/32
```

- `TRUSTED_PROXIES` is Caddy's. Without it Caddy discards the CDN's header and
  reports the CDN's own address, for every visitor.
- `TRUST_PROXY` is the server's. **It is not `2`.** A count trusts a hop only
  from a private address, and a CDN is on a public one, so at `2` every visitor
  through the CDN has the CDN's address: one rate-limit bucket for all of
  them. This section and the compose file both said `2` until B111.
  `trustProxy.test.ts` shows each case.

With both set, a visitor through the CDN and a visitor on a customer's domain
are each seen as themselves, and neither can choose their address: Caddy
believes the header only from the CDN's ranges, and a direct visitor is not in
them.

**What this does not close.** Trusting a CDN's ranges trusts everybody who can
send traffic from them, which for a shared CDN includes its other customers.
One of them could reach your server through the CDN from their own account
and, depending on what the CDN lets them set, influence the address you see.
The usual answer is to accept connections only from the CDN, and customers'
domains rule that out, because they have to arrive directly. If you do not need
the CDN, the simpler deployment is not to have one in front of the app.

**Check it after deploying.** The server logs the address it believed:

```sh
curl -s -o /dev/null -H 'X-Forwarded-For: 10.9.9.9' https://your.domain/api/health
docker compose -f docker-compose.prod.yml logs --since 1m server | grep remoteAddress | tail -3
```

`remoteAddress` should be your own public address: not `10.9.9.9`, not the
CDN's, not `172.…`. Do it once through your own name and once through a
customer's.

### Re-verification and expiry (P2)

Verification is **not permanent**. A daily sweep (02:15) re-runs the challenge
against every verified domain.

- Passing → `last_checked_at` moves; nothing else changes.
- Failing → the first failure is recorded in `verification_failed_at` and the
  reason in `last_check_error`. The domain **keeps working** for
  `DOMAIN_RECHECK_GRACE_DAYS` (default 7), so a DNS blip does not take a
  customer's site off the air. App settings shows the countdown.
- Still failing at the end of the grace window → `verified_at` is cleared. The
  public resolver 404s, the app stops answering on that host, and the `ask`
  endpoint stops authorising certificates for it.

Set `DOMAIN_RECHECK_GRACE_DAYS=0` to record failures but never expire.

**Why this exists.** Ownership is a fact about the present, not about the day
someone clicked Verify. If a customer lets `acme.com` lapse and a stranger
registers it, a permanent verification would keep serving that customer's
application on a hostname the stranger now controls — and the on-demand-TLS
recipe above would hand them a valid certificate for it, which is a
ready-made phishing page for the customer's own users. Re-verification closes
that: the challenge token is per-domain and stored, so controlling the DNS is
not by itself enough to keep (or regain) a pass.

An owner who has just fixed their DNS does not have to wait for the sweep —
**Re-check** in App settings runs the same challenge immediately.

### A domain of its own for public apps (B156)

Set `PUBLIC_APPS_DOMAIN` (for example `simitless.net`) and every workspace
gets a host under it, named by its slug: `acme.simitless.net`. That host
serves the workspace's open pages, portals, shared views and create links.
The platform's own name keeps sign-in, billing and the product itself. One
customer's phishing page then gets `acme.simitless.net` flagged, not your
platform's name. GitHub Pages and Vercel split their domains the same way.

Unset, nothing changes.

**What a workspace's host is.** Everything a verified, workspace-wide custom
domain is, without anybody claiming it:

- the short addresses (`acme.simitless.net/open/crm`);
- link previews, `robots.txt` and the sitemap;
- sessions confined to the workspace;
- signing in through the platform;
- a trusted origin;
- a certificate on first visit.

The resolver answers by the workspace's **current** slug only. A past slug
could since belong to somebody else, and sessions live on that host.

**The platform's host moves public pages there.**
- A crawler asking for `/open/acme/crm…` or `/portal/acme/crm…` on the
  platform's host gets a permanent redirect from the server. Past slugs and
  ids resolve.
- A person's browser is moved by the web app, which the proxy serves those
  paths to.
- A private app is not moved and stays "not found".
- The platform's sitemap stops listing open apps; each workspace host lists
  its own.

**DNS.** A wildcard record, `*.simitless.net`, to the proxy, as for the
platform's own name. A few names under it are never given to a workspace,
for your own records and services: `www`, `mail`, `api`, `domains` and the
rest of `RESERVED_WORKSPACE_SLUGS` (`modules/slugs.ts`). A workspace that
held one before keeps its slug but has no host under it.

**Certificates.** The shipped Caddy configuration needs no change: its
catch-all site already orders a certificate on first visit, after asking
the server, and the server now says yes for a workspace's host. Mind the
rate limit, though. The certificate authority issues about fifty
certificates per registered domain per week, and every workspace host is
one. Past a few dozen visited workspaces a week, use one wildcard
certificate for `*.simitless.net` instead. That takes the DNS-01 challenge
and a Caddy build with your DNS provider's module. Putting the apps domain
on the Public Suffix List also lifts the limit, since each host then counts
as its own registered domain. Plan for that anyway: it is what stops one
workspace's pages setting cookies for another's.

**Cookies** stay host-only, as on custom domains. A session made on
`acme.simitless.net` is good there and for Acme's workspace only.

### Sessions on custom domains

Custom domains are **origins**, so they must be allowed to make credentialed
requests. The allow-list used by CORS and by Better Auth's `trustedOrigins` is
therefore computed as the configured `CORS_ORIGIN` entries **plus every
verified custom domain**, refreshed on a 60-second TTL. Expiring or deleting a
domain withdraws its access without a restart; the management routes drop the
cache immediately.

Two properties this deliberately keeps:

- **Cookies stay host-only.** No `Domain=` attribute is ever set, so a
  browser never carries a session from `shop.acme.com` to the platform's own
  host or to another customer's domain. Two portals on two customer hostnames
  are two separate sessions.
- **A session made on a custom domain is good for that domain's workspace
  only (B130).** The line above is about the browser. It says nothing about
  the hostname's owner, who can point the name at another server and collect
  whatever cookie a visitor's browser sends. Until B130 that cookie, carried
  to the platform's host, was the visitor's whole account; an earlier version
  of this section said it "cannot be replayed" there, which was true of the
  browser and of nobody else. Now the session itself records the workspace
  (`sessions.scope_workspace_id`, with `scope_domain`), set by the server from
  the verified domain the sign-in arrived on, and is refused:
  - on any other workspace, and on any other tenant's portal;
  - on everything that manages the account: password, email, second factor,
    passkeys, API tokens, other sessions, notifications, invitations, the
    admin screens, creating a workspace;
  - on the socket, for events of any other workspace.

  It can read "my workspaces" (it gets the one), search (within it), its
  display preferences, the terms gate and whether it has to prove itself
  again before an export, and it can sign out. On a custom
  domain the web app's account pages say that the account is managed on the
  platform's host, and link there. A session made on the platform's own host
  is unchanged.

  What decides it is the `Host` the sign-in request arrives with, so a proxy
  of your own must forward it unchanged, as it already must for everything
  else about custom domains. One exception, the other way: a sign-in link
  issued for a custom domain carries its workspace in the token itself
  (B133, below), and is confined by that wherever it is followed; so does
  the code of a sign-in handed over from the platform (B134, below). Actions that ask for the password again (B57)
  ask for it on the platform's host and are then done on the custom domain
  (B136, below).
- **Origins match exactly.** The list holds full origins, never wildcards or
  suffixes, so trusting `shop.acme.com` never implies trusting `acme.com` or
  `evil-shop.acme.com`. A verified domain is trusted at `https://{domain}`
  and, when `WEB_URL` names a port, at that same port (B140): a deployment
  on `:8443` trusts `https://shop.acme.com:8443` and no other port of it.
  Custom domains therefore have to be served on the listener the platform
  is, which the hand-over already assumes (B134). In production the origin
  is `https` whatever `WEB_URL` says. In particular the CORS origin is never reflected:
  with `credentials: true`, reflecting an arbitrary origin would let any site
  on the internet make authenticated calls as a signed-in visitor.

### What a custom domain's sessions leave in the audit trail (B142)

An entry in the activity log (`user_actions.via_domain`) or in a record's
history (`entries_history.via_domain`, in each workspace's schema) says
which custom domain the session that made it was made on. It is empty for
anything done on the platform's own host, by an API token, or by a
background job.

- **Two migrations**, one in the control database and one replayed in every
  workspace's schema. Both add a nullable column and rewrite nothing.
- **It is the session's domain, not the request's `Host`.** A session made
  on `crm.acme.com` writes `crm.acme.com` wherever it is presented.
- **A record's tamper-evident chain is unaffected**: the column is not part
  of what is hashed, so chains made before the upgrade still verify.
- Entries written before the upgrade are empty, which reads as "not
  through a custom domain".

### Sign-in links on a custom domain (B133)

A portal's customer who asks for a sign-in link on `crm.acme.com` is sent a
link to `crm.acme.com`, and following it signs them in there. Until B133 the
link went to the platform's host.

- **Only for a domain that is a name for the portal's app**: the app's own
  domain, or its workspace's. Asked for anywhere else, the link is the
  platform's.
- **The link's token is bound to that domain's workspace**, in the token's
  own text (`sd1.{workspace}.{domain}.{secret}`). Presented on any host, the
  platform's included, it creates a session confined to that workspace and
  no other kind. That is the reason a link may be sent to a hostname the
  tenant controls at all.
- **The link is built from the address the request arrived on**
  (`request.protocol` and `Host`), so `TRUST_PROXY` has to be right for it
  to say `https`, as for everything else the server writes about a custom
  domain.
- The email's subject and first line name the app and the domain. Its text
  is English, as every message the server writes is.
- Password reset and the sign-up verification email are unchanged and stay
  on the platform's host.

### Portal invitations (B147)

A workspace admin can let named people into an app's portal. What that means
for whoever runs the deployment:

- **It sends mail to addresses a maker chose**, from the deployment's own
  mail domain. One workspace may send 500 invitation messages an hour, and
  one invitation may be sent again three times an hour. Neither is
  configurable. Running out stops the mail only: the invitation stands and
  is listed as not emailed.
- **With no mail server nothing is sent**, and the maker's panel says so and
  shows the portal's address to give out. (The message is still written to
  the server's log, as every unsent message is.) An invited person then has
  to prove their address some other way, a social sign-in or an account
  verified earlier, because the emailed sign-in link is not on offer either.
- **The link in the email is the portal's address**, on the workspace's own
  verified domain where it has one that is a name for the app, and on
  `WEB_URL` otherwise. It is built from stored configuration, not from the
  request. The invited address follows the `#`, so it is in no access log.
- **`portal_invitations` holds the addresses of people who are not users
  yet.** A row goes when its owner arrives, when the maker revokes it, when
  the app is deleted, and with the workspace. Nothing sweeps the ones that
  are never answered; they do not expire, by decision.
- The message is in English or French, in the invited person's language if
  they have an account that says one and the inviter's otherwise.

### Signing in on a custom domain through the platform (B134)

On a custom domain the sign-in page offers **Sign in through {platform}**.
It takes the browser to the platform's host, where the person signs in by
any method the deployment offers (or already is signed in), and brings it
back signed in on the domain, in a session confined to that domain's
workspace. A passkey, single sign-on and a social provider are reached this
way and are not offered on the custom domain itself, where none of them can
finish.

- **Three routes.** `GET /api/auth/domain/begin` and
  `GET /api/auth/domain/accept` are served on the custom domain;
  `POST /api/handover` is asked by the platform's own `/handover` page. A
  proxy of your own has to pass all of `/api/auth/*` on a custom domain to
  the server, as the shipped Caddyfile does.
- **The platform redirects to the custom domain at its own scheme and
  port**, taken from `WEB_URL`. A custom domain therefore has to be served
  the way the platform is: the same listener, `https` if the platform is.
- **A cookie on the custom domain**, `simitless.handover`, for at most
  fifteen minutes: not readable by the page, sent only to
  `/api/auth/domain`, and `SameSite=Lax` because the browser returns from
  the platform by a redirect. It is `Secure` when `WEB_URL` is `https`.
- **The code in the redirect** is single use, lives sixty seconds, and is
  worth a session confined to that domain's workspace on whichever host it
  is presented. It is in the address of one request to the custom domain,
  so it will be in that request's access log; it is spent by then.
- **Somebody the domain's workspace does not know is asked first**, on the
  platform's page. A member, or a customer with access to an app the domain
  is a name for, is not.
- **`POST /api/handover` answers only the platform's own origin** (that of
  `WEB_URL`), whatever else `CORS_ORIGIN` allows.
- A refused hand-over leaves the browser on the domain's sign-in page with
  one sentence. The reason is in the server's log, under
  `[domain-handover]`.

### No password on a custom domain (B135)

No page on a custom domain asks for a password, and the server does not
take one there.

- **The sign-in page on a custom domain is the door through the platform**
  and nothing else. Signing in, creating an account and recovering a
  password are all done on the platform's host, so that host has to be
  reachable by everybody who uses a custom domain, members and portal
  customers alike.
- **A portal on a custom domain signs its customers in by emailed link**,
  with the door beside it. That needs a mail transport: without one the
  card has no form and the door is the only way in. A deployment that
  serves portals on custom domains should configure SMTP.
- **A request carrying a password is refused there with a 403** whose body
  has `passwordElsewhere: true` and the platform's address. For
  `/api/auth/*` that is any body with a top-level `password`, `newPassword`
  or `currentPassword`; outside it, the portal's sign-up. A script that
  signs in by password has to do so against the platform's host; the
  session it gets there is not confined.
- **If the platform's own address is also registered as a custom domain**
  of some workspace, passwords stop working on it. `WEB_URL` is never
  treated as a custom domain, so this takes registering a *second* name the
  deployment is reached by and then using that name as the front door.
  Remove the domain from the workspace, or use `WEB_URL`.
- Asking for a reset by email works anywhere: it types nothing secret, and
  its link lands on the platform.

### Exports, backups and generated documents on a custom domain (B136)

These ask for a fresh proof that it is still the same person
(`STEP_UP_TTL_MINUTES`, B57). On a custom domain the proof is not given
there: the prompt sends the browser to the platform's host, the person
confirms by the method their account has, and comes back to the page they
were on with a session that is recently verified.

- It uses the same three routes as signing in through the platform (B134),
  with `proof=1` on the first. Nothing else has to be reachable.
- **The session on the custom domain is replaced by a new one** each time,
  and the old one is left to expire.
- A proof given on the platform is good on the custom domain for
  `STEP_UP_TTL_MINUTES` from when the person comes back, not from when they
  gave it.
- An API token is still exempt, on any host.

## Security headers at the edge

Set by `docker/caddy/Caddyfile`, because the web app is one `index.html` served
as static files and only the layer in front of it can attach a policy to it.
**A deployment not using that Caddyfile must set these itself** — nothing in
the application does it for the SPA.

| Header | Where | Why |
| --- | --- | --- |
| `Content-Security-Policy` | the web app's own pages | `script-src 'self'` above all: see below. |
| `Strict-Transport-Security: max-age=31536000` | every response, except on `localhost` | One year; no `includeSubDomains`, because the platform owns its own name and not the parent domain's other hosts; no `preload`, because leaving the preload list takes months. Skipped on `localhost`, where a browser would otherwise pin every local dev server to https for a year. |
| `X-Content-Type-Options: nosniff` | every response | A file served as `text/plain` is never reinterpreted as script or HTML. |
| `Referrer-Policy: strict-origin-when-cross-origin` | every response | Share and create-link URLs carry their secret in the path; another site learns only this origin, never the path. |

The last two are *defaults* (`?` in Caddy): where the server sets its own —
`/files/*` answers with `default-src 'none'; sandbox`, so an uploaded SVG or
HTML file cannot execute — the server's stricter answer stands.

**The CSP.** The built app is one bundle from `/assets`, with no inline script,
no `eval` and no third-party `<script>`; plugins that bring their own code run
in sandboxed iframes, never in the page. So `script-src 'self'` costs the app
nothing and turns an HTML-injection bug — a record value that slipped past a
sanitiser — from script running as every visitor into inert markup. The rest
of the policy is as wide as the product is: `img-src https:` for map tiles,
presigned S3 downloads and pasted image URLs; `connect-src https: wss:` for
direct-to-S3 uploads and runtime-plugin manifests the browser fetches itself;
`frame-src https:` for web-content fields, runtime-plugin views and the Office
viewer; `style-src 'unsafe-inline'` because per-app custom CSS and portal
colours are `<style>` elements. `object-src 'none'`, `base-uri 'self'` and
`form-action 'self'` close the old bypasses. It was checked against the
production build — the Vite dev server injects inline scripts and never passes
through Caddy, so a green e2e run proves nothing about this policy either way.
If you add a plugin that needs a host this does not allow, the browser console
names the directive.

**Compression and caching.** Caddy compresses everything it forwards
(`encode zstd gzip`). `docker/nginx/web.conf` serves `/assets/*` — named by
content hash, so a URL never changes meaning — with
`Cache-Control: public, max-age=31536000, immutable`, and a missing asset as a
404 rather than the SPA fallback (which would have cached a page of HTML under
a script's name for a year). `index.html` and `sw.js` are `no-cache`: each is
what names the current build, and a stale copy after a deploy points at assets
that no longer exist.

## Embedding

Two public routes are meant to be framed on a third-party site: perspective
shares (`/p/:token`) and public create-link forms
(`/create/:workspaceId/:secret`). Each has its own **Embed** control (next to
Copy/Revoke, in the perspective share block and in the schema panel's
"Public create link" respectively) that generates a copy-paste `<iframe>`
snippet pointing at the share URL with `?embed=1` appended — the flag both
pages read to drop their page-scale max-width/padding and (perspective
shares) the "Powered by Simitless" footer, neither of which belongs in a
narrow iframe.

**No route in this app had a framing policy before this** — no
`X-Frame-Options`, no `Content-Security-Policy: frame-ancestors`, on any
page, including the authenticated app shell (the only CSP header anywhere is
scoped to raw `/files/*` bytes, to stop an uploaded SVG/HTML file executing
as stored XSS on direct navigation — unrelated to framing). Shipping an
embed feature was the first time clickjacking needed an actual answer, so
the policy is default-deny with an explicit allow only where framing is now
sanctioned, set at the edge proxy rather than the API server: the app is one
`index.html` for every client-side route, so only the layer serving that
document (Caddy/nginx, not Fastify) can tell these paths apart before the
browser decides whether to render them in a frame.

The provided `docker/caddy/Caddyfile` does this:

```caddy
@embeddable {
	path /p/* /create/* /*/p/* /*/create/* /*/p/*/* /*/create/*/*
}
handle @embeddable {
	import spa_csp *        # the full policy (§Security headers), frame-ancestors *
	reverse_proxy web:80
}
handle {
	header X-Frame-Options "DENY"
	import spa_csp 'none'   # the same policy, frame-ancestors 'none'
	reverse_proxy web:80
}
```

The framing answer is the last directive of the page's whole
Content-Security-Policy rather than a header of its own — two CSP headers on
one response are both enforced, and keeping them apart is how a later edit
loosens one and not the other.

(The locale-prefixed `/*/p/*`/`/*/create/*` patterns match the app's
optional `/<locale>/...` URL prefix — the same list the crawler-bot matcher
just above it in the Caddyfile already carries.)

**A deployment not using the provided Caddy config must replicate this
itself** — add the equivalent `X-Frame-Options`/`frame-ancestors` headers at
whatever reverse proxy or static host serves the built SPA, denying framing
by default and allowing it only for `/p/*` and `/create/*`. Without it,
every page — not just the two meant to be embeddable — is framable by any
site on the internet, which is what "deployment concern" means here: TLS and
routing already were (see Custom domains above), and this is the same
category of thing.

Restricting *which* third-party origins may frame a given share (rather than
the current `frame-ancestors *`, any site at all) is a natural follow-up —
per-share/per-app allow-lists, reusing the custom-domain verification
pattern above for provenance — but isn't built; today "embeddable" means
"embeddable anywhere," matching how the share link itself already works
(anyone holding the URL can open it).

## Runtime plugins (B42)

A workspace admin can install a third-party plugin by manifest URL
(workspace settings → Plugins). What that means operationally, in one
paragraph: the **server never fetches the manifest and never executes
anything a plugin ships** — the installing admin's browser fetches the
document (the plugin host must serve it with open CORS, which is the
author's opt-in to installability) and the server stores a shape-validated
snapshot. The plugin's views are ordinary web pages loaded in members'
browsers inside `<iframe sandbox="allow-scripts">` — opaque origin, no
cookies, no popups — and fed the current view's records over a MessageChannel
bridge, push-only, with no token ever crossing.

The trust decision is the install: the plugin page runs in every member's
browser and is shown the records that member could already see, and the
page load itself reaches the plugin author's server from each viewer's
network. That is why install sits behind `workspace.edit` and lands in the
activity log (`plugin.installed` / `plugin.uninstalled`). Uninstalling
removes the offer everywhere; perspectives that stored the plugin's view
kind show a "no longer installed" notice and are otherwise untouched.

Nothing here needs proxy or CSP work beyond what the Embedding section
already prescribes: the plugin page is framed *by* the app, not the other
way around, and the iframe's `sandbox` attribute travels with the app
bundle.

## Self-host SSO (B6)

Maker sign-in through your own IdP — anything speaking OIDC with discovery
(Keycloak, Entra ID, Okta, Authelia…). Four variables:

```sh
OIDC_ISSUER=https://id.example.com/realms/acme   # discovery is <issuer>/.well-known/openid-configuration
OIDC_CLIENT_ID=simitless
OIDC_CLIENT_SECRET=…
OIDC_NAME="Acme SSO"                             # the sign-in button's label (default "SSO")
# OIDC_SCOPES="openid profile email"             # space-separated (this is the default)
```

Register the redirect URI `<BETTER_AUTH_URL>/api/auth/oauth2/callback/oidc`
with the IdP. Issuer, client id and client secret are complete-or-absent —
set all three or the button simply does not appear (`/api/meta/auth` is
what the sign-in page reads).

Two operational facts worth knowing. **The IdP is trusted for account
linking**: a directory user whose email matches an existing account signs
into that account — for enterprise SSO the directory being the authority
on who someone is is the point, but it means the IdP's email claims must
be ones you actually trust before you configure it. **One provider per
deployment**: per-workspace IdPs and domain claims are later phases, not
variables you missed.

### SAML 2.0 (B6 P3)

For the directories OIDC cannot reach — ADFS, Shibboleth, the older
commercial IdPs. Independent of the OIDC block above rather than exclusive
with it: configure both and both buttons appear, which is what a migration
between the two needs.

```sh
SAML_IDP_ENTRY_POINT=https://adfs.example.com/adfs/ls/   # where the browser is sent
SAML_IDP_ISSUER=http://adfs.example.com/adfs/services/trust
SAML_IDP_CERT=MIIC…                                      # the IdP's signing certificate
# SAML_SP_ENTITY_ID=…            # if the IdP knows us by something other than the ACS URL
# SAML_EMAIL_ATTRIBUTE=…         # the claim holding the address, when it is not the NameID
# SAML_NAME="Acme SSO"           # the sign-in button's label (default "SSO")
```

Entry point, issuer and certificate are complete-or-absent. **The
certificate is not optional**, and that is deliberate: SAML's entire
security model is the IdP's signature, so a deployment able to omit the key
would be one that accepts unsigned assertions — an authentication bypass
wearing a configuration flag.

Give the IdP `<BETTER_AUTH_URL>/api/auth/saml/acs` as both the entity id and
the assertion consumer service, or point it at
`<BETTER_AUTH_URL>/api/auth/saml/metadata` and let it import. That metadata
endpoint is public and unauthenticated on purpose — it is consumed by an
administrator who by definition cannot yet sign in, and it contains nothing
secret.

**If people come back as a new account every time**, the IdP is sending a
transient or persistent NameID rather than an address, and no
`SAML_EMAIL_ATTRIBUTE` is set. ADFS usually wants
`http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress`. The
platform refuses a NameID that is not an address rather than turning it into
one, so the symptom is a refused sign-in (`?sso=failed`, with the reason in
the server log) and not a directory of duplicate accounts.

Every refusal looks identical to the browser — one redirect to `?sso=failed`
— because the caller is unauthenticated and the difference between "bad
signature", "wrong audience" and "already used" is an oracle. The reason is
in the server log, which is where the administrator debugging their IdP is
looking anyway.

**Assertions are single-use.** A signature proves the IdP said it, not that
it is being said for the first time, so spent assertion ids are recorded in
`saml_assertions` and a replay is refused. The row is kept only until the
assertion's own `NotOnOrAfter` passes, and swept opportunistically.
