import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { evaluateFormula } from "./evaluator";

/**
 * #397 — a formula reads dates in the workspace's zone, so it agrees with the
 * cell beside it.
 *
 * Every date function read UTC. In a workspace in Vancouver a meeting at
 * 19:30 on 4 August is stored as 02:30Z on the 5th, its cell says Aug 4,
 * 7:30 PM, and `day({When})` said 5, `hour({When})` 2. At that moment
 * `today()` was the 5th as well.
 *
 * The package's test script runs this again under two other host zones, and
 * the answers must not move with them.
 */
const VANCOUVER = "America/Vancouver";
/** 19:30 on Tuesday 4 August in Vancouver (PDT, UTC-7). */
const MEETING = "2026-08-05T02:30:00.000Z";

const run = (formula: string, zone?: string, data: Record<string, unknown> = {}) =>
  evaluateFormula(formula, { "f-when": MEETING, ...data }, zone ? { zone } : undefined);

describe("a formula's dates in the workspace's zone", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(MEETING));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("reads a stored moment as the workspace's wall clock", () => {
    expect(run("day({{f-when}})", VANCOUVER)).toBe(4);
    expect(run("hour({{f-when}})", VANCOUVER)).toBe(19);
    expect(run("minute({{f-when}})", VANCOUVER)).toBe(30);
    expect(run("weekday({{f-when}})", VANCOUVER)).toBe(2); // Tuesday
    expect(run("dayname({{f-when}})", VANCOUVER)).toBe("Tuesday");
    expect(run("isweekend({{f-when}})", VANCOUVER)).toBe(false);
    expect(run("startofday({{f-when}})", VANCOUVER)).toBe("2026-08-04T00:00");
    expect(run("formatdate({{f-when}})", VANCOUVER)).toBe("Aug 4, 2026");
  });

  it("knows what day it is where the workspace is", () => {
    expect(run("today()", VANCOUVER)).toBe("2026-08-04");
    expect(run("now()", VANCOUVER)).toBe("2026-08-04T19:30");
    expect(run("today()", "Asia/Tokyo")).toBe("2026-08-05");
    expect(run('age("2000-08-05")', VANCOUVER)).toBe(25);
    expect(run('age("2000-08-05")', "UTC")).toBe(26);
  });

  it("chains on the workspace's wall clock", () => {
    expect(run('day(dateadd({{f-when}}, 1, "day"))', VANCOUVER)).toBe(5);
    expect(run("day(startofday({{f-when}}))", VANCOUVER)).toBe(4);
    expect(run("hour(now())", VANCOUVER)).toBe(19);
  });

  it("measures elapsed time between moments, not wall clocks", () => {
    // The start of the workspace's day, back as the moment it is.
    expect(run("timestamp(startofday({{f-when}}))", VANCOUVER)).toBe(
      Date.parse("2026-08-04T07:00:00Z") / 1000,
    );
    expect(run("timestamp({{f-when}})", VANCOUVER)).toBe(Date.parse(MEETING) / 1000);
    expect(run('datediff("2026-08-04T19:00", {{f-when}}, "minutes")', VANCOUVER)).toBe(30);
    // Across the autumn change in Los Angeles, midnight to 03:00 is four hours.
    expect(
      run('datediff("2026-11-01T00:00", "2026-11-01T03:00", "hours")', "America/Los_Angeles"),
    ).toBe(4);
    expect(run('ispast("2026-08-04T19:00")', VANCOUVER)).toBe(true);
    expect(run('isfuture("2026-08-04T20:00")', VANCOUVER)).toBe(true);
    expect(run("fromtimestamp({{f-ts}})", VANCOUVER, { "f-ts": Date.parse(MEETING) / 1000 })).toBe(
      "2026-08-04T19:30",
    );
  });

  it("leaves a date alone: it has no zone to read it in", () => {
    expect(run('day("2026-08-04")', VANCOUVER)).toBe(4);
    expect(run('day("2026-08-04")', "Asia/Tokyo")).toBe(4);
    expect(run('weekday("2026-08-04")', "Pacific/Kiritimati")).toBe(2);
  });

  it("answers as before in a workspace with no zone", () => {
    for (const zone of [undefined, "UTC", "Not/AZone"]) {
      expect(run("day({{f-when}})", zone)).toBe(5);
      expect(run("hour({{f-when}})", zone)).toBe(2);
      expect(run("today()", zone)).toBe("2026-08-05");
      expect(run("now()", zone)).toBe("2026-08-05T02:30");
      expect(run("timestamp(startofday({{f-when}}))", zone)).toBe(
        Date.parse("2026-08-05T00:00:00Z") / 1000,
      );
    }
  });

  it("does not leak its zone into the next evaluation", () => {
    expect(run("hour({{f-when}})", VANCOUVER)).toBe(19);
    expect(run("hour({{f-when}})")).toBe(2);
    // An evaluation that fails still puts the zone back.
    expect(String(run("nosuchfunction({{f-when}})", VANCOUVER))).toMatch(/^#ERR/);
    expect(run("hour({{f-when}})")).toBe(2);
  });
});
