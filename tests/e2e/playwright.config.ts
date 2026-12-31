import { defineConfig } from "@playwright/test";

/**
 * End-to-end smoke suite (M20b). Requires the dev Postgres (docker compose)
 * to be up; the API and web servers are started automatically.
 */
export default defineConfig({
  testDir: "./specs",
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: "http://localhost:5173",
    trace: "retain-on-failure",
    // Sandboxes and CI images often ship a Chromium that doesn't match the
    // build this Playwright expects, which fails every browser test with
    // "Executable doesn't exist". Point PLAYWRIGHT_CHROMIUM_PATH at the one
    // that is installed instead of re-downloading (unset = default lookup).
    ...(process.env.PLAYWRIGHT_CHROMIUM_PATH
      ? { launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH } }
      : {}),
  },
  webServer: [
    {
      // B45 — a real Redis, so the suite runs the multi-node paths the way a
      // scaled deployment does: shared lock stores AND the event fan-out
      // between the two API instances below. No persistence — state that
      // matters across runs would defeat the fresh-database discipline.
      command: 'redis-server --port 6390 --save "" --appendonly no',
      port: 6390,
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      // B6 — a minimal OIDC IdP, so SSO sign-in is a real code exchange with
      // a real RS256 id_token rather than an inspection. See oidc-idp.mjs for
      // what it does and does not prove.
      command: "node oidc-idp.mjs",
      url: "http://localhost:5556/.well-known/openid-configuration",
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      // B6 P3 — a SAML IdP that really signs, so `saml-signin.spec.ts` is a
      // crypto round-trip rather than an inspection. It must be up before the
      // API instances below, which read its certificate out of it at boot;
      // Playwright starts these in order and waits for each `url` to answer.
      command: "node saml-idp.mjs",
      url: "http://localhost:5557/health",
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      // B59 — a GeoIP service that really answers over HTTP, so the provider
      // plugin, its registration and the sign-in path that consumes it are
      // exercised together. See geoip-double.mjs for what it does and does
      // not prove.
      command: "node geoip-double.mjs",
      url: "http://localhost:5559/health",
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      // A tiny in-memory S3, so the S3 driver and the direct-upload path are
      // actually exercised. Both were previously shipped on inspection alone —
      // every other file spec runs on the local-disk driver. See s3-double.mjs
      // for what it does and does not prove.
      command: "node s3-double.mjs",
      url: "http://localhost:4569/simitless-test?list-type=2",
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
      // 403 without a signature is the double working correctly, and is what
      // Playwright's readiness probe will see.
      ignoreHTTPSErrors: true,
    },
    {
      // A second server instance, configured for S3 against that double. A
      // separate process rather than switching the whole suite: the driver is
      // chosen at boot, and the local-disk assertions elsewhere are worth
      // keeping. Same database, so accounts are shared.
      command: "pnpm --filter @simitless/server dev",
      url: "http://localhost:3002/api/health",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      cwd: "../..",
      env: {
        PORT: "3002",
        RATE_LIMIT_SIGNUP_PER_HOUR: "100000",
        RATE_LIMIT_WORKSPACES_PER_HOUR: "100000",
        RATE_LIMIT_PUBLIC_PER_MINUTE: "100000",
        // L1 — the platform admin alone signs in a couple of dozen times a
        // run, all from 127.0.0.1; the guess limits have their own unit test.
        RATE_LIMIT_SIGNIN_PER_IP: "100000",
        RATE_LIMIT_SIGNIN_PER_ACCOUNT: "100000",
        S3_BUCKET: "simitless-test",
        S3_ENDPOINT: "http://localhost:4569",
        S3_REGION: "us-east-1",
        S3_ACCESS_KEY_ID: "test-access-key",
        S3_SECRET_ACCESS_KEY: "test-secret-key",
        // Small enough that a modest test file is genuinely multipart: the
        // point is to exercise splitting and reassembly, not to move
        // gigabytes through a test.
        MAX_UPLOAD_MB: "64",
        // Two server processes share one Postgres, and its `max_connections`
        // is 100 by default. This instance serves one spec file, so it gets a
        // thin allowance and leaves the ceiling to :3001 — without which the
        // suite fails as `sorry, too many clients already` on whichever
        // request came next, nowhere near the cause.
        DB_POOL_MAX: "2",
        DB_CONTROL_POOL_MAX: "4",
        // B45 — same Redis as :3001, so a lock or event on either instance
        // is real on both. This is what `realtime-fanout.spec.ts` proves.
        REDIS_URL: "redis://localhost:6390",
        // The storage audit is an admin operation, and the only instance with
        // a bucket to audit is this one. Same address as :3001 so one account
        // is an admin on both — they share the database.
        ADMIN_EMAILS: "platform-admin@example.test",
        GEOIP_PROVIDER: "http",
        TRUST_PROXY: "1",
        GEOIP_URL: "http://localhost:5559/lookup/{ip}",
        // B156 — a domain for public apps, on this instance only: switched on
        // for the whole suite it would move every public page a spec opens
        // off the host its session is on. `apps-domain.spec.ts` asks this
        // instance, naming hosts under it in `Host`.
        PUBLIC_APPS_DOMAIN: "apps.example.test",
      },
    },
    {
      // B6 P3 — the IdP above mints a fresh signing key per run, so its
      // certificate cannot be a literal here: it does not exist until that
      // process is up. Fetching it in the command is what lets the key stay
      // uncommitted — a signing key in the repository is a signing key
      // somebody eventually uses somewhere real. Playwright has already
      // waited for :5557/health by the time this runs.
      command:
        "sh -c 'SAML_IDP_CERT=$(curl -sf http://localhost:5557/cert) " +
        "SAML_IDP_ISSUER=$(curl -sf http://localhost:5557/entity-id) " +
        "exec pnpm --filter @simitless/server dev'",
      url: "http://localhost:3001/api/health",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      cwd: "../..",
      // The suite signs up ~80 accounts and creates ~50 workspaces, all from
      // one address — exactly the shape the production abuse limits exist to
      // stop. Raise them here so the tests exercise features rather than the
      // limiter; the limiter has its own tests (`app.rateLimit.test.ts`).
      env: {
        RATE_LIMIT_SIGNUP_PER_HOUR: "100000",
        RATE_LIMIT_WORKSPACES_PER_HOUR: "100000",
        RATE_LIMIT_PUBLIC_PER_MINUTE: "100000",
        // L1 — the platform admin alone signs in a couple of dozen times a
        // run, all from 127.0.0.1; the guess limits have their own unit test.
        RATE_LIMIT_SIGNIN_PER_IP: "100000",
        RATE_LIMIT_SIGNIN_PER_ACCOUNT: "100000",
        // A plan that raises nothing and lowers one thing, so
        // `entitlements.spec.ts` can prove a plan is actually enforced. Only
        // a workspace whose `settings.plan` names it is affected, so this
        // cannot leak into another spec.
        PLAN_LIMITS: '{"e2e-tiny":{"limits":{"entries":1},"features":["e2e-feature"]}}',
        // Small on purpose: `ai-budgets.spec.ts` proves the refusal. The
        // bucket is keyed by user id and every test signs up a fresh one, so
        // this cannot leak into another spec.
        AI_CALLS_PER_HOUR_PER_USER: "2",
        // R3: the deployment provides AI, so `ai-platform-key.spec.ts` can
        // exercise a hosted setup. The endpoint is RFC 6761's reserved
        // `.invalid` and cannot resolve — the point of these specs is which
        // configuration is *chosen* and what it reports, never a completion.
        AI_PROVIDER: "openai-compatible",
        AI_MODEL: "platform-test-model",
        AI_BASE_URL: "http://platform-ai.invalid/v1",
        AI_API_KEY: "sk-platform-not-a-real-key",
        // Priced so a metered call is not silently free, and so the admin
        // report has a number to show.
        AI_PRICES: '{"platform-test-model":{"input":100000,"output":500000}}',
        // The free tier: a second, cheaper provider, and the plan names that
        // opt out of it. Same `.invalid` endpoint — these specs assert which
        // configuration is *chosen*, never a completion.
        AI_FREE_PROVIDER: "openai-compatible",
        AI_FREE_MODEL: "platform-free-test-model",
        AI_FREE_BASE_URL: "http://platform-free-ai.invalid/v1",
        AI_FREE_API_KEY: "sk-free-not-a-real-key",
        AI_PAID_PLANS: "team,business",
        // M37 phase 0: the deployment gate open, so `schema-telemetry.spec.ts`
        // can exercise the *workspace* gate — which is the one that defaults
        // to off and is therefore the one worth testing.
        SCHEMA_TELEMETRY: "true",
        // B32 feedback has somewhere to go, so `feedback.spec.ts` exercises the
        // route rather than its "not configured on this server" refusal.
        FEEDBACK_EMAIL: "ops@example.test",
        // One fixed address is a platform admin, so the /admin screens are
        // reachable from a test at all — they never were. Every other spec
        // signs up a random address and therefore stays a non-admin, which is
        // what keeps the "refuses non-admins" assertions meaningful.
        ADMIN_EMAILS: "platform-admin@example.test",
        GEOIP_PROVIDER: "http",
        TRUST_PROXY: "1",
        GEOIP_URL: "http://localhost:5559/lookup/{ip}",
        // B45 — locks and events shared with the :3002 instance through the
        // Redis above; the whole suite now runs the multi-node code paths.
        REDIS_URL: "redis://localhost:6390",
        // B6 — the deployment's own IdP is the double above, so
        // `sso-oidc.spec.ts` exercises a real code exchange. Every other
        // spec merely gains an extra button on the sign-in form.
        OIDC_ISSUER: "http://localhost:5556",
        OIDC_CLIENT_ID: "simitless-e2e",
        OIDC_CLIENT_SECRET: "e2e-not-a-real-secret",
        OIDC_NAME: "Acme SSO",
        // B42 P2 — this deployment points admins at a catalogue of
        // installable plugins. The URL is all the server ever holds: the
        // admin's BROWSER fetches it, so the port below is served by the
        // spec's own fixture host rather than by anything started here.
        // Fixed rather than ephemeral precisely because this value has to be
        // known before the fixture exists.
        PLUGIN_CATALOGUE_URL: "http://127.0.0.1:5991/catalogue.json",
        // B6 P3 — the rest of the SAML configuration. The certificate and
        // issuer are NOT here: they come from the IdP through the command
        // above, because they are minted at its startup.
        SAML_IDP_ENTRY_POINT: "http://localhost:5557/sso",
        SAML_SP_ENTITY_ID: "http://localhost:3001/api/auth/saml/acs",
        SAML_NAME: "Acme SAML",
        // B73 — the whole suite runs with a tile server that is not
        // OpenStreetMap's. `map-tiles.spec.ts` asserts the setting reaches the
        // browser, and pointing it at a reserved `.invalid` host means no spec
        // here can quietly fetch a real tile if that plumbing ever breaks.
        MAP_TILE_URL: "https://tiles.simitless.invalid/{z}/{x}/{y}.png",
        MAP_TILE_ATTRIBUTION: "Test tiles",
        // B74 — empty is the setting for "send no addresses anywhere", and
        // running the whole suite that way proves the off path AND means no
        // spec can put a made-up address into OSM's public Nominatim.
        GEOCODER_URL: "",
        // B169 — the GeoIP double answers for a road router as well.
        ROUTER_URL: "http://localhost:5559/route/v1/driving/{from};{to}",
      },
    },
    {
      // On 127.0.0.1 by name, not on whatever `localhost` means here. The
      // suite reaches this one server under two names: `localhost:5173` is
      // the platform, and `127.0.0.1:5173` is a second host standing in for
      // a custom domain (custom-domain.spec.ts). Left to itself Vite listens
      // on the first address `localhost` resolves to, which is 127.0.0.1 in
      // a sandbox with no IPv6 and `::1` on a GitHub runner — where the
      // second name was refused, the first test to open it failed, and the
      // eighteen behind it in that serial file never ran (2026-12-03, the
      // first day those tests met CI).
      //
      // `localhost` still reaches it: a browser and Playwright's own client
      // both try the other loopback address when one refuses. The reverse
      // is not true, which is why it is this address that is named. `url`
      // below stays `localhost` so that a machine where that fallback did
      // not happen fails here, once, and not six hundred times.
      command: "pnpm --filter @simitless/web dev --host 127.0.0.1",
      url: "http://localhost:5173",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      cwd: "../..",
    },
  ],
});
