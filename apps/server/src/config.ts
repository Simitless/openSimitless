import { fileURLToPath } from "node:url";
import { z } from "zod";

// Load the repo-root .env in development (no-op if absent; prod uses real env vars).
try {
  process.loadEnvFile(fileURLToPath(new URL("../../../.env", import.meta.url)));
} catch {
  /* no .env file — fine */
}

const FLAG_WORDS: Record<string, boolean> = {
  true: true,
  "1": true,
  yes: true,
  on: true,
  false: false,
  "0": false,
  no: false,
  off: false,
};

/**
 * An on/off setting. Not `z.coerce.boolean()`, which is `Boolean(value)` —
 * under which every non-empty string is true, `SCHEMA_TELEMETRY=false`
 * included, and an operator turning a thing off turns it on. A word this does
 * not recognise fails at boot rather than being guessed at, because a flag
 * read the wrong way is exactly the mistake nobody finds by looking.
 */
export function envFlag(fallback: boolean) {
  return z
    .string()
    .optional()
    .transform((raw, ctx) => {
      const word = raw?.trim().toLowerCase() ?? "";
      if (word === "") return fallback;
      const flag = FLAG_WORDS[word];
      if (flag !== undefined) return flag;
      ctx.addIssue({ code: "custom", message: `expected true or false, got "${raw}"` });
      return z.NEVER;
    });
}

const envSchema = z.object({
  NODE_ENV: z.string().default("development"),
  PORT: z.coerce.number().default(3001),
  /**
   * On SIGTERM, how long `/api/ready` answers 503 before the server stops
   * listening. Behind a balancer that probes readiness, this is the window in
   * which it notices and stops sending new requests; with nothing probing
   * (one container, the compose stack) there is nothing to wait for, hence 0.
   */
  SHUTDOWN_DRAIN_MS: z.coerce.number().min(0).default(0),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  CONTROL_DATABASE_URL: z
    .string()
    .default("postgres://simitless:simitless@localhost:5433/simitless_control"),
  DATA_DATABASE_URL: z
    .string()
    .default("postgres://simitless:simitless@localhost:5433/simitless_data"),
  BETTER_AUTH_URL: z.string().default("http://localhost:3001"),
  BETTER_AUTH_SECRET: z.string().default("dev-only-secret-change-me"),
  /** Encrypts stored workspace credentials; falls back to the auth secret. */
  CREDENTIALS_SECRET: z.string().default(""),
  /** Public URL of the web app, used in email links. */
  WEB_URL: z.string().default("http://localhost:5173"),
  /**
   * How long a deleted file's object waits before the sweep removes it.
   *
   * Not a tuning knob so much as a correctness one: a deleted record can be
   * rolled back from `entries_history`, and a restored row pointing at files
   * that were deleted the same second would be worse than the leak this
   * whole mechanism exists to fix. Keep it at least as long as anybody is
   * likely to notice a mistaken delete.
   */
  ORPHAN_GRACE_DAYS: z.coerce.number().default(7),
  /**
   * How long a multipart upload may sit unfinished before the audit aborts it.
   *
   * Days rather than hours, and for a reason worth stating: an upload of a
   * 40 GB asset over a domestic connection is legitimately old and legitimately
   * incomplete, and aborting one because a cron job ran destroys hours of
   * somebody's transfer with nothing to show for it. The cost of waiting is
   * storage on parts nobody can see; the cost of not waiting is a customer's
   * afternoon.
   */
  INCOMPLETE_UPLOAD_DAYS: z.coerce.number().default(7),
  /**
   * How long per-day bandwidth rows are kept.
   *
   * Defaults ON, like `TIMINGS_RETENTION_DAYS` and for the same reason: the
   * table grows with time and tenants rather than with the platform, so
   * "forever" is a decision nobody makes deliberately. 400 days rather than a
   * round year so this month can still be compared with the same month last
   * year, which is the one comparison a bandwidth figure is actually for.
   */
  BANDWIDTH_RETENTION_DAYS: z.coerce.number().default(400),
  /** B33: current platform terms version; bumping it re-prompts every user. */
  TERMS_VERSION: z.string().default("1"),
  /** B33: operator-hosted terms/privacy URLs; empty = the built-in pages. */
  PLATFORM_TERMS_URL: z.string().default(""),
  PLATFORM_PRIVACY_URL: z.string().default(""),
  /** Local storage driver root (used when S3 is not configured). */
  UPLOADS_DIR: z.string().default("./uploads"),
  /** B23 retention (days; 0 = keep forever). Legacy kept history 180 days. */
  HISTORY_RETENTION_DAYS: z.coerce.number().default(0),
  ACTIONS_RETENTION_DAYS: z.coerce.number().default(0),
  /**
   * B32 page timings (days; 0 = keep forever). Unlike the two above this
   * defaults ON, because the table grows with *traffic* rather than with the
   * platform — it is the one store where keeping everything is a decision
   * nobody makes deliberately. 90 days is long enough to compare a release
   * against the one before it.
   */
  TIMINGS_RETENTION_DAYS: z.coerce.number().default(90),
  /**
   * B23 P2 dormant accounts (days; 0 = never). Legacy marked at ~10 months
   * and deleted 2 months after the warning email.
   */
  DORMANT_ACCOUNT_DAYS: z.coerce.number().default(0),
  DORMANT_DELETE_GRACE_DAYS: z.coerce.number().default(60),
  /**
   * M61 demo reaper: reclaim guest-only workspaces idle this many days
   * (0 = never). The landing page mints a real workspace per one-click demo
   * from an anonymous session, so without this the catalog only grows —
   * which is why it is a prerequisite for per-type storage, not a nicety.
   * Only ever touches workspaces whose sole member is a guest account.
   */
  DEMO_REAP_IDLE_DAYS: z.coerce.number().default(30),
  /**
   * M49 P2 custom-domain re-verification. Verified domains are re-challenged
   * daily; one that keeps failing for this many days loses its verified state
   * and stops resolving (and stops being a trusted origin). 0 disables the
   * expiry, but the sweep still records the failure for the owner to see.
   * The grace window exists so a transient DNS blip cannot take a live
   * customer domain off the air.
   */
  DOMAIN_RECHECK_GRACE_DAYS: z.coerce.number().default(7),
  /**
   * B119 — the host name a customer points their own domain at, shown on
   * the custom domains screen as the record to create. Unset, it is the host
   * of `WEB_URL`, which is right unless that name goes through a CDN: then
   * it has to be a second, DNS-only name (see modules/domainTarget.ts).
   */
  CUSTOM_DOMAIN_TARGET: z.string().default(""),
  /**
   * B156 — a registrable domain of its own for what customers publish:
   * `<workspace>.<this>` serves a workspace's open pages, portals, published
   * views and create links, and the platform's host redirects to it. Kept
   * apart from the name people sign in and pay on, so that one customer's
   * phishing page gets that customer's name flagged and not the platform's.
   * Unset, everything is served on the platform's host as before.
   */
  PUBLIC_APPS_DOMAIN: z
    .string()
    .default("")
    .transform((value) =>
      value
        .trim()
        .toLowerCase()
        .replace(/^\.+|\.+$/g, ""),
    ),
  /**
   * Scheduled workspace backups: keep the newest N daily snapshots
   * (0 = scheduled backups off; manual "back up now" always works) and,
   * beyond those, the newest snapshot of each of the last M weeks.
   */
  BACKUP_KEEP_DAILY: z.coerce.number().default(0),
  BACKUP_KEEP_WEEKLY: z.coerce.number().default(0),
  /** Backup archive root for the local driver (S3 uses backups/ keys). */
  BACKUPS_DIR: z.string().default("./backups"),
  /** S3-compatible storage: setting S3_BUCKET switches the file driver to S3. */
  S3_BUCKET: z.string().optional(),
  S3_REGION: z.string().default("auto"),
  /** e.g. https://s3.amazonaws.com or a MinIO/R2 endpoint. */
  S3_ENDPOINT: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  /** Lifetime of presigned S3 GET urls, seconds. */
  S3_SIGNED_URL_TTL: z.coerce.number().default(3600),
  /** Redis for shared edit locks across server instances; unset = in-memory. */
  REDIS_URL: z.string().optional(),
  /** Sentry error monitoring; unset = disabled. */
  SENTRY_DSN: z.string().optional(),
  /** OTLP traces endpoint (e.g. http://localhost:4318/v1/traces); unset = no OTel. */
  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().optional(),
  /**
   * B59 — where an IP address is, and who is allowed to know.
   *
   * Empty (the default) means no lookup happens at all: the risk score falls
   * back to what it can see without geography — a new device, a new network —
   * which still catches most of what matters. Deliberately off by default,
   * because an IP address is personal data and neither answer should be
   * imposed on an operator who has not chosen it.
   *
   * `maxmind` reads a local GeoLite2/GeoIP2 City file and is the recommended
   * setting: no network call, no third party. `http` calls the service at
   * `GEOIP_URL` instead, which is easier to run and makes that service a
   * processor of your users' addresses.
   */
  GEOIP_PROVIDER: z.enum(["", "maxmind", "http"]).default(""),
  /** Path to a GeoLite2/GeoIP2 City .mmdb, for GEOIP_PROVIDER=maxmind. */
  GEOIP_MAXMIND_DB: z.string().default(""),
  /** Endpoint for GEOIP_PROVIDER=http; `{ip}` marks where the address goes. */
  GEOIP_URL: z.string().default(""),
  /** Bearer token for GEOIP_URL, when the service wants one. */
  GEOIP_TOKEN: z.string().default(""),
  /**
   * B57 — how long a step-up proof stands before bulk export and backups ask
   * again. `0` turns the gate off entirely, which a single-user self-host may
   * reasonably want; there is no separate on/off key, because two settings
   * that can contradict each other are two settings to get wrong.
   */
  STEP_UP_TTL_MINUTES: z.coerce.number().default(15),
  /** Per-workspace entry cap; 0 = unlimited. */
  MAX_ENTRIES_PER_WORKSPACE: z.coerce.number().default(0),
  /** Cap on applications per workspace (0 = unlimited); overridable per workspace. */
  MAX_APPS_PER_WORKSPACE: z.coerce.number().default(0),
  /**
   * B117 — custom domains one workspace may claim, proved or not
   * (0 = unlimited); a plan or a per-workspace override can raise it.
   *
   * On by default, unlike the two above: every claimed name can have a
   * certificate ordered for it, and the certificate authority's allowance is
   * the deployment's, not the workspace's. Ten is far more than a workspace
   * with one app per customer-facing name needs and far fewer than it takes
   * to use that allowance up.
   */
  MAX_CUSTOM_DOMAINS_PER_WORKSPACE: z.coerce.number().default(10),
  /** Cap on applications one user may create in a workspace (0 = unlimited). */
  MAX_APPS_PER_USER: z.coerce.number().default(0),
  /**
   * Apps one user may create per hour, across all workspaces. Unlike the total
   * caps this is always on: it bounds the damage a stolen session or runaway
   * script can do, without limiting how many apps a legitimate user owns.
   */
  MAX_APPS_PER_USER_PER_HOUR: z.coerce.number().default(30),
  /**
   * Workspaces one user may own (0 = unlimited). Every other quota is per
   * workspace, so without this a free tier's allowance multiplies by creating
   * workspaces. A plan raises it through `PLAN_LIMITS`' `maxWorkspacesPerUser`.
   */
  MAX_WORKSPACES_PER_USER: z.coerce.number().default(0),
  /**
   * Per-workspace storage cap in MB; 0 = unlimited. Overridable per workspace
   * via `workspaces.settings.quotaStorageMb`, like the entry and app caps.
   *
   * Applies to both drivers since the usage counter exists (`storageUsage.ts`).
   * It used to be enforced by walking the uploads directory, which meant it
   * was enforced on local disk and nowhere else — an S3 deployment had no cap
   * at all, which is the wrong way round for the one that costs money.
   */
  MAX_STORAGE_MB_PER_WORKSPACE: z.coerce.number().default(0),
  /** Comma-separated emails with access to /api/admin. */
  ADMIN_EMAILS: z.string().default(""),
  /**
   * B28 — OAuth sign-in for **portal end-users** (M48 P3).
   *
   * Deployment-wide rather than per app, and that is the design rather than a
   * shortcut. A per-app client id would mean every maker registering their own
   * OAuth application with Google or GitHub, proving a domain, and handing this
   * platform a client secret to store — a large ask, and a secret-custody
   * problem, in exchange for a consent screen that says their name instead of
   * the operator's. One client per deployment is what a hosted platform
   * normally is, and a self-hoster registering their own is exactly the same
   * two variables.
   *
   * Absent = the provider is simply not offered. Nothing here is required, and
   * a deployment with none configured behaves precisely as it did before.
   *
   * Maker sign-in is deliberately untouched: that is B6 (SSO), a different
   * question with different requirements (directories, domain claims, SCIM).
   */
  GOOGLE_CLIENT_ID: z.string().default(""),
  GOOGLE_CLIENT_SECRET: z.string().default(""),
  GITHUB_CLIENT_ID: z.string().default(""),
  GITHUB_CLIENT_SECRET: z.string().default(""),
  /**
   * B6 — maker sign-in through the deployment's own IdP (Keycloak, Entra,
   * Okta, Authelia…). One OIDC provider per deployment: a self-hosted
   * instance is one organisation's install with one directory behind it.
   * Issuer + client id + client secret are complete-or-absent (see
   * `auth/oidcProvider.ts`); name and scopes are cosmetic/optional.
   */
  OIDC_ISSUER: z.string().default(""),
  OIDC_CLIENT_ID: z.string().default(""),
  OIDC_CLIENT_SECRET: z.string().default(""),
  OIDC_NAME: z.string().default(""),
  OIDC_SCOPES: z.string().default(""),
  // B6 P3 — SAML 2.0 for the ADFS/Shibboleth-era directories OIDC does not
  // reach. Complete-or-absent on the first three; see auth/samlProvider.ts.
  SAML_IDP_ENTRY_POINT: z.string().default(""),
  SAML_IDP_ISSUER: z.string().default(""),
  SAML_IDP_CERT: z.string().default(""),
  SAML_SP_ENTITY_ID: z.string().default(""),
  SAML_EMAIL_ATTRIBUTE: z.string().default(""),
  SAML_NAME: z.string().default(""),
  /**
   * B42 P2 — where admins discover installable plugins. A JSON document of
   * `{entries: [{name, displayName, description, manifestUrl}]}`, fetched by
   * the ADMIN'S BROWSER (never by this server, so no SSRF surface — the same
   * reasoning manifests themselves follow) and served with open CORS.
   *
   * Unset means no catalogue section at all, which is the right default: a
   * curated list is one operator's judgement, and shipping ours to every
   * self-hoster would be a recommendation we cannot stand behind for their
   * deployment. A listed plugin is a bookmark, not a blessing — installing
   * one goes through the same fetch-validate-snapshot path as a typed URL.
   */
  PLUGIN_CATALOGUE_URL: z.string().default(""),
  /**
   * B151 — ask, once a day, whether a newer release exists, and show the
   * answer in /admin. Off by default: a self-hosted instance contacts nobody
   * its operator did not name, and this is the one request that would go to
   * us. When on, it sends the running version and nothing else; the
   * receiving end counts instances per version without keeping addresses.
   */
  UPDATE_CHECK: envFlag(false),
  /** B151 — where the update check asks. Ours unless you mirror it. */
  UPDATE_CHECK_URL: z.string().trim().default("https://simitless.org/latest.json"),
  /**
   * B73 — where a map draws its tiles.
   *
   * The only host a member's browser reaches on its own (B72 established the
   * rest of that list, and locks it). A tile request tells whoever serves it
   * roughly where somebody is looking and from which address, so a deployment
   * that went to the trouble of holding its own data can hold this too by
   * pointing these at its own server. The default is OpenStreetMap's, which
   * works out of the box and is what the readiness check reports as a decision
   * nobody has made yet rather than as a green tick.
   *
   * `{z}`, `{x}`, `{y}` and an optional `{s}` are filled in by the client.
   */
  /**
   * B74 — where an address is turned into coordinates.
   *
   * The heavier sibling of MAP_TILE_URL: a tile request says roughly where
   * somebody looked, this one sends the address they typed, in full. It was
   * OSM's public Nominatim hard-coded into the route with no way to change it
   * and no way to turn it off.
   *
   * `{q}` marks where the query goes. **Empty means off** — the geocode route
   * answers 501 and nothing leaves — because a deployment that asked for
   * nothing to leave must be able to have that, and quietly falling back to
   * the public service would be the opposite of what emptying it asked for.
   *
   * The response is read as Nominatim's, so this points at a Nominatim you
   * run or something speaking its search API, which is also how OSM's own
   * usage policy expects any real volume to be served.
   */
  GEOCODER_URL: z
    .string()
    .default("https://nominatim.openstreetmap.org/search?format=json&limit=5&q={q}"),
  /**
   * B169 — who knows the roads, for a map's "by road". Read as OSRM's route
   * service: `{from}` and `{to}` are filled in as `lng,lat`. Empty, which is the
   * default, means maps measure in a straight line only: OSRM's own server is a
   * demonstration and asks not to be built on, so no default would be right.
   */
  ROUTER_URL: z.string().default(""),
  MAP_TILE_URL: z.string().default("https://tile.openstreetmap.org/{z}/{x}/{y}.png"),
  /** Attribution HTML shown on the map. Most tile licences require one. */
  MAP_TILE_ATTRIBUTION: z
    .string()
    .default('&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'),
  /**
   * B32: where in-app and exit feedback is sent. Comma-separated. Falls back to
   * ADMIN_EMAILS when unset, so a server that has admins configured already has
   * somewhere for feedback to land.
   */
  FEEDBACK_EMAIL: z.string().default(""),
  /**
   * Trust `X-Forwarded-For` when the server sits behind a reverse proxy.
   * Unset = trust nobody (correct when the server is directly exposed).
   * Behind Caddy/nginx on the same host, `1` (one hop) is the safe answer;
   * `true` trusts the whole chain, and a comma-separated list trusts named
   * addresses/CIDRs.
   *
   * This is load-bearing for every per-IP limit below: without it each
   * request appears to come from the proxy, so one shared bucket would hold
   * the entire internet. With it mis-set to `true` on a directly-exposed
   * server, a caller can forge the header and get a bucket per fake IP.
   */
  TRUST_PROXY: z.string().default(""),
  /**
   * Abuse protection for the unauthenticated surfaces. All are per client IP
   * and **on by default** (unlike the opt-in retention/backup jobs — a public
   * endpoint with no limit is a liability, not a preference). `0` disables one.
   */
  RATE_LIMIT_SIGNUP_PER_HOUR: z.coerce.number().default(50),
  RATE_LIMIT_WORKSPACES_PER_HOUR: z.coerce.number().default(30),
  RATE_LIMIT_PUBLIC_PER_MINUTE: z.coerce.number().default(120),
  /**
   * L1 — guesses at a credential (password sign-in, a second factor, a
   * step-up proof) per 15 minutes, counted per client address AND per account
   * — see `auth/attemptLimits.ts` for why neither alone is enough. Sized so
   * an office behind one address never meets the first, and a person who has
   * forgotten their password never meets the second.
   */
  RATE_LIMIT_SIGNIN_PER_IP: z.coerce.number().default(300),
  RATE_LIMIT_SIGNIN_PER_ACCOUNT: z.coerce.number().default(30),
  /**
   * AI budgets. Usage is always recorded; these bound what it can cost.
   * Both default to off — the provider key is the operator's, so the
   * platform does not presume a ceiling — but an operator who sets one gets
   * it enforced before the provider request, not after.
   */
  /**
   * The biggest file a direct-to-bucket upload may claim, in MB. `0` = no
   * platform ceiling (the store's own still applies: 5 TB on S3).
   *
   * This does NOT bound the proxy upload, which is capped far lower by
   * `@fastify/multipart` because those bytes go through server memory. The
   * default here is generous on purpose — the customers this exists for
   * collaborate on video and 3D assets — and an operator selling storage
   * should lower it.
   */
  MAX_UPLOAD_MB: z.coerce.number().default(5120),
  /**
   * Postgres connections one server process may hold.
   *
   * `DB_POOL_MAX` is per *data-plane* pool (one per active workspace database,
   * itself LRU-capped — see db/routing.ts), `DB_CONTROL_POOL_MAX` is the single
   * control pool.
   *
   * Configurable because the ceiling is not ours: Postgres has one
   * `max_connections` and every instance draws on it. Run three servers behind
   * a load balancer against a default `max_connections = 100` and the
   * arithmetic stops working — which surfaces as `sorry, too many clients
   * already` on whatever request happened to be next, nowhere near the cause.
   * The defaults are what a single instance has always used.
   */
  DB_POOL_MAX: z.coerce.number().min(1).default(4),
  DB_CONTROL_POOL_MAX: z.coerce.number().min(1).default(10),
  AI_CALLS_PER_HOUR_PER_USER: z.coerce.number().default(0),
  AI_TOKENS_PER_DAY_PER_WORKSPACE: z.coerce.number().default(0),
  /**
   * The platform's own AI provider (R3).
   *
   * Without this every workspace has to bring its own key before a single AI
   * feature does anything — which is a fine story for a self-hoster and a poor
   * one for a hosted product: "paste an API key" is the first thing a new user
   * sees, and most of them do not have one. Set these and AI works out of the
   * box; a workspace that configures its own still overrides it, which is what
   * "bring your own key" now means — an escape valve for people who want their
   * own billing, rather than the price of entry.
   *
   * Unset (the default) is exactly the behaviour that existed before: no
   * platform key, workspace config or nothing.
   */
  AI_PROVIDER: z.enum(["", "anthropic", "openai-compatible"]).default(""),
  AI_MODEL: z.string().default(""),
  AI_BASE_URL: z.string().default(""),
  AI_API_KEY: z.string().default(""),
  /**
   * Let WORKSPACE-configured endpoints — a workspace's AI `baseUrl`, an app's
   * SMTP host — reach private and loopback addresses (and SMTP any port).
   *
   * Off by default because on a shared host those are SSRF: any workspace
   * admin could point them at cloud metadata or an internal service and read
   * the answer back. On a single-tenant self-host the workspace admins *are*
   * the operator, and "Ollama on localhost" is the documented sovereign
   * setup, so this is the switch that keeps it working. The operator's own
   * `AI_BASE_URL`/`AI_FREE_BASE_URL`/`SMTP_URL` are trusted either way.
   * `false`, `0` or unset is off — not `z.coerce.boolean`, which reads the
   * string "false" as true.
   */
  ALLOW_PRIVATE_TENANT_ENDPOINTS: z
    .string()
    .default("")
    .transform((value) => ["1", "true", "yes", "on"].includes(value.trim().toLowerCase())),
  /**
   * A second, cheaper provider for the free tier — COMMERCIAL.md §2.1's
   * largest single lever, and the one that costs a config value rather than
   * an engineering project.
   *
   * Point it at a small hosted model, or at a model you run yourself
   * (`openai-compatible` + a `llama.cpp`/vLLM/Ollama URL, with
   * `AI_MAX_CONCURRENCY` set). A completion from hardware you already rent has
   * a marginal cost of approximately zero, which is what makes a free tier
   * bounded by capacity rather than by spend.
   *
   * **Tiering is off unless `AI_FREE_MODEL` is set.** Leaving it unset is
   * exactly today's behaviour — one platform provider for everybody — so no
   * deployment changes shape by upgrading.
   */
  AI_FREE_PROVIDER: z.enum(["", "anthropic", "openai-compatible"]).default(""),
  AI_FREE_MODEL: z.string().default(""),
  AI_FREE_BASE_URL: z.string().default(""),
  AI_FREE_API_KEY: z.string().default(""),
  /**
   * Which `workspaces.settings.plan` values count as paying, comma-separated
   * (e.g. `team,business,enterprise`).
   *
   * Named rather than inferred because *this* repo does not know what a plan
   * is — billing lives in the commercial build (ARCHITECTURE.md). All the open
   * platform needs is a list of strings it can compare against, so a paid
   * deployment can set the plan from wherever its subscriptions live without
   * this code learning anything about subscriptions.
   *
   * A workspace whose plan is not on the list — including every workspace that
   * has none — is on the free tier.
   */
  AI_PAID_PLANS: z.string().default(""),
  /**
   * What each plan raises, as JSON: `{"team":{"limits":{"entries":50000},
   * "features":["sso"]}}`. Plan names are matched against
   * `workspaces.settings.plan` case-insensitively.
   *
   * This is the OPEN build's way to have plans mean something without any
   * billing code: an operator writes the table, and whoever sets the plan
   * string (a commercial build, or an admin by hand) decides who is on it.
   * A hosted build with real subscriptions registers an entitlements
   * provider instead, which is consulted first — see
   * `modules/entitlements.ts`.
   *
   * Unset (the default) means no plan raises anything, which is exactly how
   * the platform behaved before plans could raise anything.
   */
  PLAN_LIMITS: z.string().default(""),
  /**
   * M37 phase 0 — collect schema-level signals for the learning corpus.
   *
   * **Off by default, and one of two gates.** A workspace must also have
   * `settings.schemaTelemetry === true`; an operator turning this on does not
   * opt their customers in. Nothing leaves the deployment either way — the
   * rows land in this instance's own control database, and the platform calls
   * home nowhere.
   *
   * What is recorded is structure: which field kinds a table had, what was
   * suggested, whether it was taken. Never record data, never config values,
   * never ids — see `modules/ai/canonical.ts`.
   */
  SCHEMA_TELEMETRY: envFlag(false),
  /** Days of corpus kept; 0 = forever (the point of a corpus). */
  SCHEMA_TELEMETRY_RETENTION_DAYS: z.coerce.number().default(0),
  /**
   * Spend, in money rather than tokens. `AI_PRICES` is a JSON object of
   * `{"<model prefix>": {"input": µ¢/Mtok, "output": µ¢/Mtok}}` and overrides
   * the built-in table completely; see `modules/ai/pricing.ts` for why the
   * built-in one is a starting point and not a fact.
   *
   * `AI_PRICE_DEFAULT_*` price a model the table does not know. Zero — a model
   * we cannot price is free — is right for a self-hoster running a local
   * model and wrong for anyone selling AI, who should set it high enough that
   * an unrecognised model is bounded rather than unmetered.
   */
  /**
   * How many AI calls may be in flight at once; `0` = unbounded.
   *
   * Unbounded is right against a hosted API — concurrency is the provider's
   * problem — and wrong against a model you run yourself. An inference box
   * that serves four completions comfortably serves forty *badly*: all of
   * them crawl, none finishes, and the requests time out in a heap. Setting
   * this to what the hardware actually sustains turns overload into a queue,
   * which is a wait somebody can be told about.
   *
   * `AI_QUEUE_MAX_WAIT_MS` bounds how long any one caller waits, and
   * `AI_QUEUE_MAX_DEPTH` how many may wait at all. Past either, the call is
   * refused with 503 and a `Retry-After` rather than joining a pile of
   * requests whose callers have long since given up. See `modules/ai/queue.ts`.
   */
  AI_MAX_CONCURRENCY: z.coerce.number().default(0),
  AI_QUEUE_MAX_WAIT_MS: z.coerce.number().default(30_000),
  AI_QUEUE_MAX_DEPTH: z.coerce.number().default(100),
  AI_PRICES: z.string().default(""),
  AI_PRICE_DEFAULT_INPUT: z.coerce.number().default(0),
  AI_PRICE_DEFAULT_OUTPUT: z.coerce.number().default(0),
  /**
   * A ceiling on what one workspace may spend per UTC day, in micro-cents
   * (1¢ = 1000 µ¢; `AI_MAX_SPEND_PER_DAY_PER_WORKSPACE=50000` is 50¢). This is
   * what `AI_TOKENS_PER_DAY_PER_WORKSPACE` was reaching for and could not
   * express. Both work; either one tripping refuses the call.
   */
  AI_MAX_SPEND_PER_DAY_PER_WORKSPACE: z.coerce.number().default(0),
});

export const env = envSchema.parse(process.env);

if (env.NODE_ENV === "production" && env.BETTER_AUTH_SECRET === "dev-only-secret-change-me") {
  throw new Error("BETTER_AUTH_SECRET must be set in production");
}
