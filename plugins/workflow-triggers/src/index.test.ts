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

const at = (iso: string) => new Date(iso).getTime();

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
    const isDue = (cron: unknown, since: number, now: number) =>
      trigger("schedule").isDue!({ cron }, { since, now });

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
