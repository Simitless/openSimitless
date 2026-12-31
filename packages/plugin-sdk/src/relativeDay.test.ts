import { describe, expect, it } from "vitest";
import { relativeDay, relativeDayOffset, resolveRelativeDay } from "./relativeDay";

describe("a day named by its distance from today", () => {
  it("reads the words and the distances", () => {
    expect(relativeDayOffset("today")).toBe(0);
    expect(relativeDayOffset("yesterday")).toBe(-1);
    expect(relativeDayOffset("tomorrow")).toBe(1);
    expect(relativeDayOffset("today-7")).toBe(-7);
    expect(relativeDayOffset(" Today + 30 ")).toBe(30);
    expect(Object.is(relativeDayOffset("today-0"), 0)).toBe(true);
  });

  it("leaves everything else alone", () => {
    for (const other of ["2026-08-04", "now", "today-", "today7", "todays", "", 7, null, ["today"]])
      expect(relativeDayOffset(other), JSON.stringify(other)).toBeNull();
  });

  it("writes what it reads", () => {
    for (const offset of [-400, -1, 0, 1, 30])
      expect(relativeDayOffset(relativeDay(offset))).toBe(offset);
  });

  it("is on the asker's calendar, and crosses months and clock changes", () => {
    const now = new Date("2026-03-29T00:30:00.000Z");
    expect(resolveRelativeDay("today", now, "UTC")).toBe("2026-03-29");
    expect(resolveRelativeDay("today", now, "America/Los_Angeles")).toBe("2026-03-28");
    // Paris loses an hour that night; the next day is still the next day.
    expect(resolveRelativeDay("tomorrow", now, "Europe/Paris")).toBe("2026-03-30");
    expect(resolveRelativeDay("today+3", now, "UTC")).toBe("2026-04-01");
    expect(resolveRelativeDay("now", now, "UTC")).toBeNull();
  });
});
