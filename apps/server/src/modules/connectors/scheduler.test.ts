import { describe, expect, it } from "vitest";
import { connectorDueNow } from "./scheduler";

/**
 * Mirrors `workflows/scheduler.test.ts`'s `dueNow` coverage: the actual scan
 * loop needs Postgres (`forEachWorkspace`) and a database, so it is proven by
 * `tests/e2e/specs/connectors.spec.ts`; this is the pure "is it due" math.
 */
describe("connectorDueNow", () => {
  const HOUR = 60 * 60 * 1000;

  it("is false without a schedule", () => {
    expect(connectorDueNow({}, 0, Date.now())).toBe(false);
  });

  it("fires once the cron's next run has passed since the last sync", () => {
    const now = new Date("2026-01-01T00:00:00Z").getTime();
    const since = now - HOUR; // last synced an hour ago
    // Hourly on the hour: due, since a run was scheduled inside the window.
    expect(connectorDueNow({ schedule: "0 * * * *" }, since, now)).toBe(true);
  });

  it("is not due before the next scheduled run", () => {
    const now = new Date("2026-01-01T00:05:00Z").getTime();
    const since = now - 2 * 60 * 1000; // synced 2 minutes ago
    // Hourly: the next run isn't until 01:00, well past `now`.
    expect(connectorDueNow({ schedule: "0 * * * *" }, since, now)).toBe(false);
  });

  it("never throws on a malformed cron expression, and is simply never due", () => {
    expect(connectorDueNow({ schedule: "not a cron" }, 0, Date.now())).toBe(false);
  });

  it("ignores a non-string schedule value", () => {
    expect(connectorDueNow({ schedule: 12345 }, 0, Date.now())).toBe(false);
  });
});
