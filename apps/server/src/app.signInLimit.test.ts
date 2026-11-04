import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * L1 wiring: the credential-guess limits are attached to `/sign-in/email` and
 * count per account as well as per address — the case Better Auth's own
 * in-memory, per-address limiter cannot see. Same shape as
 * `app.rateLimit.test.ts`: limits of 1 set before the app is imported, so the
 * second request is refused before any handler (or database) is reached.
 */
describe("sign-in guesses are limited per address and per account", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    vi.stubEnv("RATE_LIMIT_SIGNIN_PER_IP", "2");
    vi.stubEnv("RATE_LIMIT_SIGNIN_PER_ACCOUNT", "1");
    vi.resetModules();
    const { buildApp } = await import("./app");
    app = await buildApp();
  });

  afterAll(async () => {
    await app?.close();
    vi.unstubAllEnvs();
  });

  const signIn = (ip: string, email: string) =>
    app.inject({
      method: "POST",
      url: "/api/auth/sign-in/email",
      remoteAddress: ip,
      payload: { email, password: "a-wrong-password-1" },
    });

  it("refuses a second guess at one account even from a different address", async () => {
    expect((await signIn("203.0.113.30", "target@example.com")).statusCode).not.toBe(429);
    // A botnet rotating addresses is exactly what a per-address limit misses.
    const again = await signIn("203.0.113.31", "Target@Example.com");
    expect(again.statusCode).toBe(429);
    expect(again.headers["retry-after"]).toBe("900");
  });

  it("refuses one address sweeping many accounts", async () => {
    expect((await signIn("203.0.113.40", "a@example.com")).statusCode).not.toBe(429);
    expect((await signIn("203.0.113.40", "b@example.com")).statusCode).not.toBe(429);
    expect((await signIn("203.0.113.40", "c@example.com")).statusCode).toBe(429);
  });
});
