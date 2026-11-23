import { describe, expect, it } from "vitest";
import { FUNCTIONS } from "./evaluator";

/**
 * #396 — a formula's answer does not depend on the server process's zone.
 *
 * Computed values are stored, recomputed when a dependency changes, and hashed
 * into the certification digest, so a result that moves with the host's `TZ`
 * silently rewrites stored data when the same build runs somewhere else. The
 * library says "everything here is UTC" (functions/dates.ts), and two paths
 * escaped it:
 *
 * - its own date & times come back without a `Z` (`2026-08-04T10:00`), and
 *   `new Date()` reads a string with no offset as the *host's* local time, so
 *   any function chained on another's answer moved with `TZ`;
 * - `formatdate` formatted without `timeZone: "UTC"`.
 *
 * These pass on a UTC host whatever the code does, which is how the bug
 * survived: the package's `test` script runs this suite again under
 * America/Vancouver and Asia/Kolkata (one behind, one half an hour off), and
 * that is where they bite.
 */
const F = FUNCTIONS as Record<string, (...args: unknown[]) => unknown>;
const call = (name: string, ...args: unknown[]) => F[name]!(...args);

describe("formula dates on any server", () => {
  it("reads the library's own date & time back as the moment it named", () => {
    const tenOClock = call("datetime", 2026, 8, 4, 10, 0);
    expect(tenOClock).toBe("2026-08-04T10:00");
    expect(call("hour", tenOClock)).toBe(10);
    expect(call("day", call("datetime", 2026, 8, 4, 22, 0))).toBe(4);
    expect(call("timestamp", "2026-08-04T10:00")).toBe(Date.parse("2026-08-04T10:00:00Z") / 1000);
  });

  it("chains without drifting", () => {
    expect(call("dateadd", "2026-08-04T10:00", 1, "hour")).toBe("2026-08-04T11:00");
    expect(call("day", call("startofday", "2026-08-04T22:00:00.000Z"))).toBe(4);
    expect(call("hour", call("endofday", "2026-08-04"))).toBe(23);
  });

  it("formats a date as the date it is", () => {
    expect(call("formatdate", "2026-08-04")).toBe("Aug 4, 2026");
    expect(call("formatdate", "2026-08-04T23:30:00.000Z")).toBe("Aug 4, 2026");
  });

  it("reads a written-out date or time with no zone as UTC's", () => {
    // `new Date("Aug 4, 2026")` is local midnight; in Kolkata that is the 3rd
    // in UTC, and the stored value said the 3rd.
    expect(call("datevalue", "Aug 4, 2026")).toBe("2026-08-04");
    expect(call("day", "4 August 2026")).toBe(4);
    expect(call("hour", "2026-08-04 10:00")).toBe(10);
    expect(call("hour", "Aug 4, 2026 10:00")).toBe(10);
  });

  it("leaves a value that names its own zone alone", () => {
    expect(call("hour", "2026-08-04T10:00:00+02:00")).toBe(8);
    expect(call("hour", "2026-08-04T10:00:00.000Z")).toBe(10);
    expect(call("hour", "Tue, 04 Aug 2026 10:00:00 GMT")).toBe(10);
  });

  it("takes a unit in the plural, as people write it", () => {
    // It used to fall back to a day for any unit it did not know, so
    // `dateadd(x, 1, "hours")` added a day.
    expect(call("dateadd", "2026-08-04T10:00", 2, "hours")).toBe("2026-08-04T12:00");
    expect(call("dateadd", "2026-08-04", 2, "weeks")).toBe("2026-08-18");
    expect(call("datediff", "2026-08-04T10:00", "2026-08-04T13:00", "hours")).toBe(3);
  });
});
