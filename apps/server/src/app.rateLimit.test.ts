import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";

/**
 * Wiring test for the abuse-protection limits: proves the guard is attached
 * to the account-minting paths (and NOT to session reads) by driving the real
 * Fastify app with injected requests.
 *
 * The limits are set to 1 through the environment *before* the app module is
 * imported, so a single follow-up request trips them — which also keeps the
 * test off the database entirely: the limiter answers before any handler runs.
 */
describe("rate limits are wired to the abusable routes", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    vi.stubEnv("RATE_LIMIT_SIGNUP_PER_HOUR", "1");
    vi.stubEnv("RATE_LIMIT_PUBLIC_PER_MINUTE", "1");
    vi.resetModules();
    const { buildApp } = await import("./app");
    app = await buildApp();
  });

  afterAll(async () => {
    await app?.close();
    vi.unstubAllEnvs();
  });

  const signUp = (ip: string) =>
    app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      remoteAddress: ip,
      payload: { email: `probe-${Math.random()}@example.com`, password: "a-strong-password-1" },
    });

  it("429s the second account minted from one address, with Retry-After", async () => {
    const first = await signUp("203.0.113.10");
    // The first request is allowed through to Better Auth (whatever it answers,
    // it is not our 429).
    expect(first.statusCode).not.toBe(429);

    const second = await signUp("203.0.113.10");
    expect(second.statusCode).toBe(429);
    expect(second.headers["retry-after"]).toBe("3600");
    expect(second.json()).toEqual({
      error: expect.stringContaining("too many accounts"),
    });
  });

  it("limits each address separately", async () => {
    await signUp("203.0.113.20");
    expect((await signUp("203.0.113.20")).statusCode).toBe(429);
    expect((await signUp("203.0.113.21")).statusCode).not.toBe(429);
  });

  it("does not limit session reads — they fire on every page load", async () => {
    const reads = await Promise.all(
      Array.from({ length: 5 }, () =>
        app.inject({
          method: "GET",
          url: "/api/auth/get-session",
          remoteAddress: "203.0.113.30",
        }),
      ),
    );
    for (const read of reads) expect(read.statusCode).not.toBe(429);
  });

  it("budgets the public read surface per address", async () => {
    const first = await app.inject({
      method: "GET",
      url: "/api/templates",
      remoteAddress: "203.0.113.40",
    });
    expect(first.statusCode).toBe(200);
    const second = await app.inject({
      method: "GET",
      url: "/api/templates",
      remoteAddress: "203.0.113.40",
    });
    expect(second.statusCode).toBe(429);
    expect(second.headers["retry-after"]).toBe("60");
  });
});
