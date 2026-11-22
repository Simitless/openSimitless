import { describe, expect, it } from "vitest";
import { dueNow } from "./scheduler";

/**
 * What the once-a-minute scan decides, against the deployment's real registry.
 *
 * This file used to test the scheduler's own `isDue` cron helper, which is now
 * the `schedule` trigger's (`@simitless/workflow-triggers`, where the same four
 * cron cases live). The scan's *decision* — which is the part that had no test
 * — is what is left here: that it asks the registry rather than comparing
 * `kind` to the string "schedule", and that the kinds which are not time-driven
 * are passed over rather than fired or thrown on.
 */
const at = (iso: string) => new Date(`${iso}Z`).getTime();
const window = { since: at("2026-07-15T08:59:30"), now: at("2026-07-15T09:00:30") };

describe("the scheduled-workflow scan", () => {
  it("fires a trigger whose plugin says it is due", () => {
    expect(dueNow({ kind: "schedule", cron: "0 9 * * *" }, window.since, window.now, "UTC")).toBe(
      true,
    );
  });

  it("does not fire it outside its window", () => {
    expect(
      dueNow(
        { kind: "schedule", cron: "0 9 * * *" },
        at("2026-07-15T09:01:00"),
        at("2026-07-15T09:02:00"),
        "UTC",
      ),
    ).toBe(false);
  });

  it("hands the workspace's zone to the trigger (#390)", () => {
    // 09:00 in Los Angeles in July is 16:00Z; nine UTC is another moment.
    const trigger = { kind: "schedule", cron: "0 9 * * *" };
    const la = "America/Los_Angeles";
    expect(dueNow(trigger, at("2026-07-15T15:59:30"), at("2026-07-15T16:00:30"), la)).toBe(true);
    expect(dueNow(trigger, window.since, window.now, la)).toBe(false);
  });

  it("answers the same whatever zone the server process is in", () => {
    // The bug was the host's `TZ` deciding: UTC on the shipped images, and
    // anything at all on a self-hosted machine. Node re-reads `TZ` when it is
    // assigned, so this asks the same question on a machine in Kolkata.
    const trigger = { kind: "schedule", cron: "0 9 * * *" };
    const la = "America/Los_Angeles";
    const before = process.env.TZ;
    process.env.TZ = "Asia/Kolkata";
    try {
      expect(new Date(2026, 0, 1).getTimezoneOffset()).toBe(-330);
      expect(dueNow(trigger, at("2026-07-15T15:59:30"), at("2026-07-15T16:00:30"), la)).toBe(true);
      // Nine in Kolkata (03:30Z), which is what croner read without a zone.
      expect(dueNow(trigger, at("2026-07-15T03:29:30"), at("2026-07-15T03:30:30"), la)).toBe(false);
    } finally {
      if (before === undefined) delete process.env.TZ;
      else process.env.TZ = before;
    }
  });

  it("never fires the triggers that are not time-driven", () => {
    for (const kind of ["manual", "entryCreated", "entryUpdated"]) {
      expect(dueNow({ kind, cron: "* * * * *" }, window.since, window.now, "UTC"), kind).toBe(
        false,
      );
    }
  });

  it("passes over a kind no plugin claims instead of throwing every minute", () => {
    expect(
      dueNow({ kind: "whenPigsFly", cron: "* * * * *" }, window.since, window.now, "UTC"),
    ).toBe(false);
  });
});
