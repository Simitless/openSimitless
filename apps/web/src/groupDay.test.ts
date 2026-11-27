import { describe, expect, it } from "vitest";
import { dayGroupOf } from "./groupDay";

/**
 * #399 — the day a value groups under, when a table is grouped by it.
 *
 * The table grouped by the raw stored value, so a date & time made one group
 * per instant, headed by its UTC string: two meetings fifteen minutes apart on
 * the 4th in Vancouver were two groups headed `2026-08-05T02:30:00.000Z` and
 * `2026-08-05T02:45:00.000Z`, a different day from the cells under them.
 */
describe("dayGroupOf", () => {
  const VANCOUVER = "America/Vancouver";

  it("groups a date & time by its day in the zone it is read in", () => {
    expect(dayGroupOf("datetime", "2026-08-05T02:30:00.000Z", VANCOUVER)).toBe("2026-08-04");
    expect(dayGroupOf("datetime", "2026-08-05T02:45:00.000Z", VANCOUVER)).toBe("2026-08-04");
    expect(dayGroupOf("datetime", "2026-08-05T02:30:00.000Z", "Asia/Tokyo")).toBe("2026-08-05");
  });

  it("groups a period by the day it starts", () => {
    const span = { start: "2026-08-05T02:30:00.000Z", end: "2026-08-07T02:30:00.000Z" };
    expect(dayGroupOf("startend", span, VANCOUVER)).toBe("2026-08-04");
  });

  it("groups a date by itself, whatever the zone", () => {
    expect(dayGroupOf("date", "2026-08-04", "Asia/Tokyo")).toBe("2026-08-04");
  });

  it("leaves anything else, or an unreadable value, to the ordinary grouping", () => {
    expect(dayGroupOf("text", "2026-08-04", VANCOUVER)).toBeNull();
    expect(dayGroupOf("datetime", "not a time", VANCOUVER)).toBeNull();
    expect(dayGroupOf("startend", { start: 3 }, VANCOUVER)).toBeNull();
    expect(dayGroupOf("date", "4 August", VANCOUVER)).toBeNull();
  });
});
