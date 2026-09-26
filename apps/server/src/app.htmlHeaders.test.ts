import { createHash } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "./app";
import { PLATFORM_PAGE_CSP } from "./modules/html";

/**
 * The pages the server writes itself carry a policy, and every response
 * forbids sniffing — through the real app, because a header set in the wrong
 * hook or on the wrong encapsulation context is invisible to a unit test of
 * the helper that sets it.
 */
describe("headers on what the server serves", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
  });

  afterAll(async () => {
    await app?.close();
  });

  it("forbids MIME sniffing on an ordinary API reply", async () => {
    const response = await app.inject({ method: "GET", url: "/api/health" });
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("and on an error, which is the reply most likely to echo its input", async () => {
    const response = await app.inject({ method: "GET", url: "/api/no-such-route?<script>" });
    expect(response.statusCode).toBe(404);
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("gives the email-verification landing the platform page policy", async () => {
    // An invalid token answers without touching the database.
    const response = await app.inject({ method: "GET", url: "/api/me/emails/verify?token=nope" });
    expect(response.statusCode).toBe(400);
    expect(response.headers["content-type"]).toContain("text/html");
    expect(response.headers["content-security-policy"]).toBe(PLATFORM_PAGE_CSP);
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("admits the API reference's inline script by hash, and no other inline script", async () => {
    const response = await app.inject({ method: "GET", url: "/api/docs" });
    const policy = String(response.headers["content-security-policy"]);
    const scriptSrc = policy
      .split(";")
      .map((directive) => directive.trim())
      .find((directive) => directive.startsWith("script-src"));
    expect(scriptSrc).toMatch(/^script-src 'self' 'sha256-[^']+'$/);
    const inline = /<script>([\s\S]*?)<\/script>/.exec(response.body)?.[1] ?? "";
    expect(inline).toContain("SwaggerUIBundle");
    const hash = createHash("sha256").update(inline).digest("base64");
    expect(policy).toContain(`'sha256-${hash}'`);
  });
});
