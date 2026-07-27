import { describe, expect, it } from "vitest";
import { tooManyRequests } from "./rateLimit";

/** Minimal reply double: records what the guard would have sent. */
function replyDouble() {
  const sent: { status?: number; body?: unknown; headers: Record<string, unknown> } = {
    headers: {},
  };
  return {
    sent,
    header(name: string, value: string | number) {
      sent.headers[name] = value;
      return this;
    },
    code(status: number) {
      sent.status = status;
      return {
        send(body: unknown) {
          sent.body = body;
          return body;
        },
      };
    },
  };
}

const request = (ip: string) => ({ ip });

describe("tooManyRequests", () => {
  it("allows up to the limit, then 429s with Retry-After", async () => {
    const bucket = `test-allow-${Math.random()}`;
    for (let attempt = 0; attempt < 3; attempt++) {
      const reply = replyDouble();
      expect(
        await tooManyRequests(request("10.0.0.1"), reply, { bucket, windowMs: 60_000, max: 3 }),
      ).toBe(false);
      expect(reply.sent.status).toBeUndefined();
    }
    const reply = replyDouble();
    expect(
      await tooManyRequests(request("10.0.0.1"), reply, { bucket, windowMs: 60_000, max: 3 }),
    ).toBe(true);
    expect(reply.sent.status).toBe(429);
    expect(reply.sent.headers["Retry-After"]).toBe(60);
    expect(reply.sent.body).toEqual({ error: expect.stringContaining("too many requests") });
  });

  it("buckets per client address — one abuser does not lock everyone out", async () => {
    const bucket = `test-per-ip-${Math.random()}`;
    const options = { bucket, windowMs: 60_000, max: 1 };
    expect(await tooManyRequests(request("10.0.0.2"), replyDouble(), options)).toBe(false);
    expect(await tooManyRequests(request("10.0.0.2"), replyDouble(), options)).toBe(true);
    // A different address still has its full budget.
    expect(await tooManyRequests(request("10.0.0.3"), replyDouble(), options)).toBe(false);
  });

  it("keeps separate budgets per bucket", async () => {
    const suffix = Math.random();
    const ip = request("10.0.0.4");
    const first = { bucket: `a-${suffix}`, windowMs: 60_000, max: 1 };
    const second = { bucket: `b-${suffix}`, windowMs: 60_000, max: 1 };
    expect(await tooManyRequests(ip, replyDouble(), first)).toBe(false);
    expect(await tooManyRequests(ip, replyDouble(), first)).toBe(true);
    expect(await tooManyRequests(ip, replyDouble(), second)).toBe(false);
  });

  it("max <= 0 disables the limit (the platform's env convention)", async () => {
    const bucket = `test-off-${Math.random()}`;
    for (let attempt = 0; attempt < 10; attempt++) {
      const reply = replyDouble();
      expect(
        await tooManyRequests(request("10.0.0.5"), reply, { bucket, windowMs: 60_000, max: 0 }),
      ).toBe(false);
      expect(reply.sent.status).toBeUndefined();
    }
  });

  it("carries a caller-supplied message", async () => {
    const bucket = `test-msg-${Math.random()}`;
    const options = { bucket, windowMs: 1000, max: 1, message: "slow down please" };
    await tooManyRequests(request("10.0.0.6"), replyDouble(), options);
    const reply = replyDouble();
    await tooManyRequests(request("10.0.0.6"), reply, options);
    expect(reply.sent.body).toEqual({ error: "slow down please" });
    expect(reply.sent.headers["Retry-After"]).toBe(1);
  });
});
