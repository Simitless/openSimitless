import type { WorkflowEvent } from "@simitless/plugin-sdk";
import { describe, expect, it } from "vitest";
import plugin from "./index";

/**
 * The cron cases below are the four that lived in
 * `apps/server/src/modules/workflows/scheduler.test.ts` against the scheduler's
 * exported `isDue`, moved verbatim now that the answer belongs to the trigger
 * rather than to the scan. The rest are new, and they are new because there was
 * nothing to unit-test before: matching was an `if` inside a database loop.
 */
const trigger = (kind: string) => plugin.workflowTriggers!.find((t) => t.kind === kind)!;

// UTC, said so. These used to be bare wall clocks, which `Date` reads in the
// process's own zone; they agreed with croner only because croner read the
// expression in that same zone, so the tests passed on any machine for the
// reason the scheduler was wrong on most of them (#390).
const at = (iso: string) => new Date(`${iso}Z`).getTime();

const event = (over: Partial<WorkflowEvent> = {}): WorkflowEvent => ({
  kind: "entryCreated",
  at: at("2026-07-15T09:00:00"),
  workspaceId: "ws_1",
  appId: "app_1",
  typeId: "typ_a",
  entryId: "ent_1",
  data: {},
  ...over,
});

describe("workflow triggers", () => {
  it("registers the four the engine has always had", () => {
    expect(plugin.workflowTriggers?.map((t) => t.kind)).toEqual([
      "manual",
      "entryCreated",
      "entryUpdated",
      "schedule",
    ]);
  });

  it("each trigger is either event-driven, time-driven, or manual — never nothing by accident", () => {
    for (const t of plugin.workflowTriggers!) {
      const startable = Boolean(t.events?.length) || Boolean(t.isDue);
      expect(startable, `${t.kind}`).toBe(t.kind !== "manual");
    }
  });

  describe("entry triggers", () => {
    it("listen to their own event only", () => {
      expect(trigger("entryCreated").events).toEqual(["entryCreated"]);
      expect(trigger("entryUpdated").events).toEqual(["entryUpdated"]);
    });

    it("fire for the configured table and no other", () => {
      const matches = trigger("entryCreated").matches!;
      expect(matches({ typeId: "typ_a" }, event({ typeId: "typ_a" }))).toBe(true);
      expect(matches({ typeId: "typ_a" }, event({ typeId: "typ_b" }))).toBe(false);
    });

    it("fire for every table when none is configured", () => {
      // The engine's `if (trigger.typeId && …)`: an unset table means "any".
      const matches = trigger("entryCreated").matches!;
      expect(matches({}, event({ typeId: "typ_b" }))).toBe(true);
      expect(matches({ typeId: "" }, event({ typeId: "typ_b" }))).toBe(true);
    });

    it("contribute no placeholders — the record is the whole context", () => {
      expect(trigger("entryCreated").contextData).toBeUndefined();
    });
  });

  describe("manual", () => {
    it("is started by nothing: no events, no schedule", () => {
      expect(trigger("manual").events).toBeUndefined();
      expect(trigger("manual").isDue).toBeUndefined();
    });
  });

  describe("schedule (M20 cron trigger)", () => {
    const isDue = (cron: unknown, since: number, now: number, zone = "UTC") =>
      trigger("schedule").isDue!({ cron }, { since, now, zone });

    /** One minute either side of `iso`, the window a scan hands over. */
    const around = (iso: string) => [at(iso) - 30_000, at(iso) + 30_000] as const;

    it("fires when a cron time falls inside the window", () => {
      // Every day at 09:00; window 08:59:30 → 09:00:30.
      expect(isDue("0 9 * * *", at("2026-07-15T08:59:30"), at("2026-07-15T09:00:30"))).toBe(true);
    });

    it("does not fire outside the window", () => {
      expect(isDue("0 9 * * *", at("2026-07-15T09:01:00"), at("2026-07-15T09:02:00"))).toBe(false);
    });

    it("every-minute crons are always due for a minute-wide window", () => {
      expect(isDue("* * * * *", at("2026-07-15T10:00:00"), at("2026-07-15T10:01:00"))).toBe(true);
    });

    it("invalid expressions never fire", () => {
      expect(isDue("not a cron", at("2026-07-15T08:00:00"), at("2026-07-15T23:00:00"))).toBe(false);
      expect(isDue("99 99 * * *", at("2026-07-15T08:00:00"), at("2026-07-15T23:00:00"))).toBe(
        false,
      );
    });

    it("a workflow with no cron configured never fires", () => {
      // The scan's old `|| !workflow.trigger.cron` guard, now the trigger's own.
      expect(isDue(undefined, 0, at("2026-07-15T23:00:00"))).toBe(false);
      expect(isDue("", 0, at("2026-07-15T23:00:00"))).toBe(false);
      expect(isDue(42, 0, at("2026-07-15T23:00:00"))).toBe(false);
    });

    describe("read in the workspace's zone (#390)", () => {
      // Los Angeles rather than Vancouver: the tz data this runs on (2026e)
      // has Vancouver on UTC-7 all year, so it no longer has the clock
      // changes these are about.
      const LA = "America/Los_Angeles";

      it("runs 'every day at 9' at nine in the workspace, not at nine UTC", () => {
        // 21 November: Pacific standard time, UTC-8, so nine is 17:00Z.
        expect(isDue("0 9 * * *", ...around("2026-11-21T17:00:00"), LA)).toBe(true);
        expect(isDue("0 9 * * *", ...around("2026-11-21T09:00:00"), LA)).toBe(false);
      });

      it("runs a time the spring-forward day skips once, an hour on", () => {
        // 8 March 2026: 02:30 never happens in Los Angeles. It runs at 03:30
        // PDT (10:30Z), the same forward reading zone.ts gives a wall clock.
        expect(isDue("30 2 * * *", ...around("2026-03-08T10:30:00"), LA)).toBe(true);
        expect(isDue("30 2 * * *", at("2026-03-08T08:00:00"), at("2026-03-08T10:29:00"), LA)).toBe(
          false,
        );
      });

      it("runs a time the fall-back day repeats once, the first time", () => {
        // 1 November 2026: 01:30 happens at 08:30Z (PDT) and again at 09:30Z
        // (PST). The first, as zone.ts reads it, and not the second.
        expect(isDue("30 1 * * *", ...around("2026-11-01T08:30:00"), LA)).toBe(true);
        expect(isDue("30 1 * * *", ...around("2026-11-01T09:30:00"), LA)).toBe(false);
      });

      /**
       * The scheduler's own loop, replayed: a scan every minute (ten seconds
       * past, as a timer drifts), each asking about the window since the
       * workflow last fired, or the last minute if it has not. Returns the
       * scans that fired, as UTC times. This is what caught croner: one window
       * at a time, both clock-change days looked right.
       */
      function scansThatFire(cron: string, fromIso: string, toIso: string, zone = LA): string[] {
        const fired: string[] = [];
        let lastFired: number | undefined;
        for (let now = at(fromIso) + 10_000; now <= at(toIso); now += 60_000) {
          if (isDue(cron, lastFired ?? now - 60_000, now, zone)) {
            fired.push(new Date(now).toISOString().slice(0, 16));
            lastFired = now;
          }
        }
        return fired;
      }

      /**
       * A replay is a few hundred scans, each in memory. Alone the file runs in
       * well under a second; beside twenty-four other packages in `pnpm test`
       * one took five, and vitest's default budget is five.
       */
      const REPLAY = { timeout: 30_000 };

      it("over the spring-forward night, runs the skipped time once", REPLAY, () => {
        // 23:00 PST on the 7th to 06:00 PDT on the 8th.
        expect(scansThatFire("30 2 * * *", "2026-03-08T07:00:00", "2026-03-08T13:00:00")).toEqual([
          "2026-03-08T10:30",
        ]);
      });

      it("over the fall-back night, runs the repeated time once", REPLAY, () => {
        // 23:00 PDT on 31 October to 04:00 PST on 1 November.
        expect(scansThatFire("30 1 * * *", "2026-11-01T06:00:00", "2026-11-01T12:00:00")).toEqual([
          "2026-11-01T08:30",
        ]);
      });

      it("does not run again for a server started inside the repeated hour", REPLAY, () => {
        // Started at 01:05 PST, after 01:30 PDT had already run. croner alone
        // ran this twenty-six times, once a scan, until 01:30 PST.
        expect(scansThatFire("30 1 * * *", "2026-11-01T09:05:00", "2026-11-01T10:00:00")).toEqual(
          [],
        );
      });

      it("does not run an every-half-hour schedule twice in the repeated hour", REPLAY, () => {
        // 01:00 and 01:30 PDT, then 02:00 PST. Not 01:00 and 01:30 PST again.
        expect(scansThatFire("*/30 * * * *", "2026-11-01T07:50:00", "2026-11-01T10:10:00")).toEqual(
          ["2026-11-01T08:00", "2026-11-01T08:30", "2026-11-01T10:00"],
        );
      });

      it("on an ordinary morning, runs once at the workspace's nine", REPLAY, () => {
        expect(scansThatFire("0 9 * * *", "2026-11-21T14:00:00", "2026-11-21T20:00:00")).toEqual([
          "2026-11-21T17:00",
        ]);
        expect(
          scansThatFire("0 9 * * *", "2026-11-21T00:30:00", "2026-11-21T06:30:00", "Asia/Kolkata"),
        ).toEqual(["2026-11-21T03:30"]);
      });

      it("catches up a run a long window missed, once", () => {
        // A server down from 08:00 to 20:00 asks once, about the whole gap.
        expect(isDue("0 9 * * *", at("2026-11-21T08:00:00"), at("2026-11-21T20:00:00"), LA)).toBe(
          true,
        );
        expect(isDue("0 9 * * *", at("2026-11-21T17:00:30"), at("2026-11-21T20:00:00"), LA)).toBe(
          false,
        );
      });

      it("never fires for a zone that is not one, rather than guessing", () => {
        expect(isDue("* * * * *", ...around("2026-11-21T17:00:00"), "Mars/Olympus_Mons")).toBe(
          false,
        );
      });
    });

    it("offers {{now}} as the moment the host saw it come due", () => {
      // Read from the event, not the clock: the placeholder is the scan's
      // timestamp even when the run starts a moment later.
      const fired = at("2026-07-15T09:00:00");
      expect(trigger("schedule").contextData!({}, event({ kind: "schedule", at: fired }))).toEqual({
        now: new Date(fired).toISOString(),
      });
    });
  });
});
