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
const at = (iso: string) => new Date(iso).getTime();
const window = { since: at("2026-07-15T08:59:30"), now: at("2026-07-15T09:00:30") };

describe("the scheduled-workflow scan", () => {
  it("fires a trigger whose plugin says it is due", () => {
    expect(dueNow({ kind: "schedule", cron: "0 9 * * *" }, window.since, window.now)).toBe(true);
  });

  it("does not fire it outside its window", () => {
    expect(
      dueNow(
        { kind: "schedule", cron: "0 9 * * *" },
        at("2026-07-15T09:01:00"),
        at("2026-07-15T09:02:00"),
      ),
    ).toBe(false);
  });

  it("never fires the triggers that are not time-driven", () => {
    for (const kind of ["manual", "entryCreated", "entryUpdated"]) {
      expect(dueNow({ kind, cron: "* * * * *" }, window.since, window.now), kind).toBe(false);
    }
  });

  it("passes over a kind no plugin claims instead of throwing every minute", () => {
    expect(dueNow({ kind: "whenPigsFly", cron: "* * * * *" }, window.since, window.now)).toBe(
      false,
    );
  });
});
