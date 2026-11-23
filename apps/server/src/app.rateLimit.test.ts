import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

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

  /**
   * B25's SEO/meta routes (routes/seo.ts) are registered WITHOUT the /api
   * prefix so Caddy can route them straight to the server — which also put
   * them outside the public-read hook's `path.startsWith("/api/...")` check
   * entirely. sitemap.xml alone scans every workspace's database on every
   * hit, unauthenticated: the single most expensive endpoint the server has,
   * and until now the only one with no budget at all.
   */
  it("covers sitemap.xml under the same budget, blocked before its cross-workspace scan runs", async () => {
    // Spends the budget on a cheap path first rather than sitemap.xml itself
    // — the limiter answers from an onRequest hook, before ANY handler runs,
    // so a blocked sitemap.xml request never reaches `forEachWorkspace`. That
    // matters here: this repo's dev database has accumulated well over a
    // hundred workspaces from e2e runs, and a *successful* sitemap.xml scan
    // over all of them is seconds slower than this suite should ever wait on.
    const first = await app.inject({
      method: "GET",
      url: "/welcome",
      remoteAddress: "203.0.113.50",
    });
    expect(first.statusCode).not.toBe(429);
    const second = await app.inject({
      method: "GET",
      url: "/sitemap.xml",
      remoteAddress: "203.0.113.50",
    });
    expect(second.statusCode).toBe(429);
    expect(second.headers["retry-after"]).toBe("60");
  });

  it("shares one budget across a locale-prefixed SEO path and its locale-less form", async () => {
    const first = await app.inject({
      method: "GET",
      url: "/welcome",
      remoteAddress: "203.0.113.60",
    });
    expect(first.statusCode).not.toBe(429);
    const second = await app.inject({
      method: "GET",
      url: "/fr/welcome",
      remoteAddress: "203.0.113.60",
    });
    expect(second.statusCode).toBe(429);
  });

  it("covers robots.txt too", async () => {
    const first = await app.inject({
      method: "GET",
      url: "/robots.txt",
      remoteAddress: "203.0.113.70",
    });
    expect(first.statusCode).not.toBe(429);
    const second = await app.inject({
      method: "GET",
      url: "/robots.txt",
      remoteAddress: "203.0.113.70",
    });
    expect(second.statusCode).toBe(429);
  });

  it("does not limit /api/health — infrastructure health checks must never be throttled", async () => {
    const reads = await Promise.all(
      Array.from({ length: 5 }, () =>
        app.inject({
          method: "GET",
          url: "/api/health",
          remoteAddress: "203.0.113.80",
        }),
      ),
    );
    for (const read of reads) expect(read.statusCode).not.toBe(429);
  });
  // B111 — Caddy asks this before it gets a certificate for a customer's
  // domain, and all of its questions come from one address. `localhost` is
  // refused as a name before any lookup, so this stays off the database.
  const ask = (remoteAddress: string, headers: Record<string, string> = {}) =>
    app.inject({
      method: "GET",
      url: "/api/public/domain?domain=localhost",
      remoteAddress,
      headers,
    });

  it("does not limit the proxy's own certificate question", async () => {
    for (let asked = 0; asked < 5; asked++) {
      expect((await ask("172.18.0.5")).statusCode, `question ${asked + 1}`).toBe(404);
    }
  });

  it("still limits the same question from anybody else", async () => {
    // From the internet directly.
    expect((await ask("203.0.113.140")).statusCode).toBe(404);
    expect((await ask("203.0.113.140")).statusCode).toBe(429);
    // And through the proxy, which is how a visitor's request arrives: from a
    // private address, but carrying the header the proxy wrote.
    const viaProxy = { "x-forwarded-for": "203.0.113.141" };
    expect((await ask("172.18.0.66", viaProxy)).statusCode).toBe(404);
    expect((await ask("172.18.0.66", viaProxy)).statusCode).toBe(429);
  });
});
