import { createServer, type Server, type Socket } from "node:net";
import { controlSchema } from "@simitless/core";
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * B159 — the requests that send mail answer without waiting for it.
 *
 * Driven through the real app, Better Auth and database included, with
 * `SMTP_URL` pointing at a server that accepts connections and never says
 * a word. That is what a mail host behind a broken relay looks like, and on
 * simitless.com on 2026-12-26 it held every sign-up for two minutes.
 *
 * The greeting wait is set long in the URL on purpose: fifteen seconds is
 * well past what any of these requests may take, so a request that answers
 * in time cannot have done it by waiting the mail out.
 */
describe("mail never holds up the request that sends it", () => {
  let app: FastifyInstance;
  let silent: Server;
  // Held so they can be closed: the abandoned sends leave them open, and an
  // open connection keeps the server from closing.
  const sockets = new Set<Socket>();

  beforeAll(async () => {
    silent = createServer((socket) => {
      sockets.add(socket);
    });
    await new Promise<void>((resolve) => silent.listen(0, "127.0.0.1", resolve));
    const { port } = silent.address() as { port: number };
    vi.stubEnv("SMTP_URL", `smtp://127.0.0.1:${port}?greetingTimeout=15000`);
    vi.resetModules();
    const { buildApp } = await import("./app");
    app = await buildApp();
  });

  afterAll(async () => {
    await app?.close();
    vi.unstubAllEnvs();
    for (const socket of sockets) socket.destroy();
    await new Promise<void>((resolve) => silent.close(() => resolve()));
  });

  const email = `b159-${Date.now()}@example.com`;
  const password = "a-strong-password-1";

  it("answers a sign-up in seconds, and the account exists", async () => {
    const started = Date.now();
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      remoteAddress: "203.0.113.159",
      payload: { email, password, name: "B159" },
    });
    expect(response.statusCode, response.body).toBe(200);
    expect(Date.now() - started).toBeLessThan(5_000);

    const { controlDb } = await import("./db/control");
    const [user] = await controlDb
      .select({ id: controlSchema.users.id })
      .from(controlSchema.users)
      .where(eq(controlSchema.users.email, email));
    expect(user).toBeDefined();
  });

  it("answers a reset request for that account in seconds", async () => {
    const started = Date.now();
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/request-password-reset",
      remoteAddress: "203.0.113.159",
      payload: { email, redirectTo: "/reset-password" },
    });
    expect(response.statusCode, response.body).toBe(200);
    expect(Date.now() - started).toBeLessThan(5_000);
  });
});
