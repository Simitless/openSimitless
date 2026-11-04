import { describe, expect, it } from "vitest";
import { readinessVerdict } from "./lifecycle";

describe("readinessVerdict — should traffic come here now?", () => {
  it("is ready when every check passed", () => {
    expect(readinessVerdict({ draining: false, checks: { database: "ok", redis: "ok" } })).toEqual({
      status: 200,
      body: { ok: true, draining: false, checks: { database: "ok", redis: "ok" } },
    });
  });

  it("treats a skipped check (no Redis configured) as no objection", () => {
    const verdict = readinessVerdict({
      draining: false,
      checks: { database: "ok", redis: "skipped" },
    });
    expect(verdict.status).toBe(200);
  });

  it("is not ready when the database cannot be reached", () => {
    const verdict = readinessVerdict({
      draining: false,
      checks: { database: "failed", redis: "skipped" },
    });
    expect(verdict.status).toBe(503);
    expect(verdict.body.ok).toBe(false);
  });

  it("is not ready when Redis is configured and down", () => {
    expect(
      readinessVerdict({ draining: false, checks: { database: "ok", redis: "failed" } }).status,
    ).toBe(503);
  });

  /**
   * The point of the flag: a balancer must see this instance leave before it
   * stops listening, and healthy dependencies are no argument for sending it
   * new work.
   */
  it("is not ready once shutdown has begun, whatever the checks say", () => {
    const verdict = readinessVerdict({ draining: true, checks: { database: "ok" } });
    expect(verdict.status).toBe(503);
    expect(verdict.body).toMatchObject({ ok: false, draining: true });
  });
});
