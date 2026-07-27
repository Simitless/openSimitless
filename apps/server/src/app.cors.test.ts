import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app";

/**
 * M49 P2. Custom domains made the allowed-origin list dynamic, and the list is
 * used with `credentials: true` — so the thing worth pinning is not that CORS
 * is configured but that it stays a closed set. Reflecting an arbitrary origin
 * here would let any page on the internet make authenticated calls with a
 * signed-in visitor's cookies.
 */
describe("credentialed cross-origin access is a closed set", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
  });

  afterAll(async () => {
    await app?.close();
  });

  const preflight = (origin: string) =>
    app.inject({
      method: "OPTIONS",
      url: "/api/health",
      headers: {
        origin,
        "access-control-request-method": "GET",
      },
    });

  it("allows the platform's own configured origin", async () => {
    const response = await preflight("http://localhost:5173");
    expect(response.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
    expect(response.headers["access-control-allow-credentials"]).toBe("true");
  });

  it("does not allow an origin nobody configured or verified", async () => {
    const response = await preflight("https://evil.example");
    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("never reflects the caller's origin back", async () => {
    // The failure mode this guards: `origin: true` (reflect anything) combined
    // with credentials, which is indistinguishable from having no CORS policy.
    for (const origin of [
      "https://attacker.test",
      "http://localhost:5174", // adjacent port, still not configured
      "null",
    ]) {
      const response = await preflight(origin);
      expect(response.headers["access-control-allow-origin"], origin).not.toBe(origin);
    }
  });

  it("does not treat a verified domain as covering its neighbours", async () => {
    // Exact-origin matching: no suffix or wildcard logic, so claiming one host
    // never widens trust to a sibling or the parent domain.
    for (const origin of ["https://evil-localhost:5173", "https://localhost:5173.attacker.test"]) {
      const response = await preflight(origin);
      expect(response.headers["access-control-allow-origin"], origin).toBeUndefined();
    }
  });
});
