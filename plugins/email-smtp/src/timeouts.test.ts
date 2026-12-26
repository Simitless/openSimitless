import { createServer, type Server } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * B159 — against a real nodemailer and a real socket, not a mock: a server
 * that accepts the connection and never says hello, which is how an SMTP
 * host behind a broken relay or a half-open firewall looks from outside.
 * The test is that the send gives up in seconds and says so, where the
 * library's defaults would have waited out the whole test runner.
 */
describe("@simitless/email-smtp gives up on a silent server", () => {
  let silent: Server;
  let port = 0;

  beforeAll(async () => {
    // Holds every connection open and writes nothing.
    silent = createServer(() => {});
    await new Promise<void>((resolve) => silent.listen(0, "127.0.0.1", resolve));
    port = (silent.address() as { port: number }).port;
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    await new Promise<void>((resolve) => silent.close(() => resolve()));
  });

  it("reports failed within the greeting timeout, overridable in SMTP_URL", async () => {
    // The URL's query shortens the greeting wait to keep the test quick, and
    // proves at the same time that an operator's value wins over ours.
    vi.stubEnv("SMTP_URL", `smtp://127.0.0.1:${port}?greetingTimeout=500`);
    vi.resetModules();
    const smtp = (await import("./index")).default.emailTransports![0]!;

    const started = Date.now();
    const outcome = await smtp.send({ to: "jane@example.com", subject: "Hi", text: "body" });

    expect(outcome.status).toBe("failed");
    expect(Date.now() - started).toBeLessThan(5_000);
  });
});
