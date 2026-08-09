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
      command: "pnpm --filter @simitless/server dev",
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
        // B32 feedback has somewhere to go, so `feedback.spec.ts` exercises the
        // route rather than its "not configured on this server" refusal.
        FEEDBACK_EMAIL: "ops@example.test",
        // One fixed address is a platform admin, so the /admin screens are
        // reachable from a test at all — they never were. Every other spec
        // signs up a random address and therefore stays a non-admin, which is
        // what keeps the "refuses non-admins" assertions meaningful.
        ADMIN_EMAILS: "platform-admin@example.test",
      },
    },
    {
      command: "pnpm --filter @simitless/web dev",
      url: "http://localhost:5173",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      cwd: "../..",
    },
  ],
});
