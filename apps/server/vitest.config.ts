import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    /**
     * Two suites (`app.openapi`, `app.rateLimit`) build the whole Fastify app
     * inside `beforeAll`, and the rate-limit one calls `vi.resetModules()`
     * first, so it re-imports the entire server module graph cold. That is
     * comfortably under a second on a warm dev machine but has run past
     * vitest's 10s default on a loaded CI runner — a timeout that reports as
     * a failed suite and tells you nothing about the code.
     *
     * The hooks are legitimately slow, so give them room rather than making
     * green depend on how busy the runner is. Per-test timeout stays at the
     * default: an individual assertion taking 5s is still a real problem.
     */
    hookTimeout: 60_000,
  },
});
