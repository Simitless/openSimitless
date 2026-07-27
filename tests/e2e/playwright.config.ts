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
