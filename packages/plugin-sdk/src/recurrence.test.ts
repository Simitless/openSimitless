import { describe, expect, it } from "vitest";
import { expandSpanOccurrences, occurrenceWall, recurrenceZone } from "./recurrence";

/**
 * #394 and #395 — a recurring event repeats on its own clock, and a month
 * without its day takes the month's last.
 *
 * America/Los_Angeles, not Vancouver, for the clock change: in the tz data
 * the platform runs on (2026e), Vancouver is UTC-7 all year from March 2026.
 * Los Angeles goes back an hour at 09:00Z on 1 November 2026.
 */
const LA = "America/Los_Angeles";
const at = (iso: string) => new Date(iso);
const starts = (occurrences: { start: Date }[]) =>
  occurrences.map((occurrence) => occurrence.start.toISOString().slice(0, 16));

describe("a recurring event repeats in its own zone (#394)", () => {
  /** Daily at 09:00 in Los Angeles, from 30 October 2026 (PDT, UTC-7). */
  const daily = {
    start: "2026-10-30T16:00:00.000Z",
    end: "2026-10-30T17:00:00.000Z",
    recurrence: { freq: "daily", zone: LA },
  };

  it("keeps 09:00 in its zone through the change of clocks", () => {
    const zone = recurrenceZone(daily, undefined, "Asia/Kolkata");
    expect(zone).toBe(LA);
    expect(
      starts(expandSpanOccurrences(daily, at("2026-10-30Z"), at("2026-11-03Z"), 9, zone)),
    ).toEqual([
      "2026-10-30T16:00",
      "2026-10-31T16:00",
      "2026-11-01T17:00", // 09:00 PST
      "2026-11-02T17:00",
    ]);
  });

  it("has the same occurrences whoever reads it", () => {
    // The zone comes from the event, so a reader's zone has nowhere to enter.
    for (const workspace of ["UTC", "Asia/Kolkata", "Europe/Paris", LA]) {
      const zone = recurrenceZone(daily, undefined, workspace);
      expect(
        starts(expandSpanOccurrences(daily, at("2026-10-30Z"), at("2026-11-03Z"), 9, zone)),
      ).toEqual(["2026-10-30T16:00", "2026-10-31T16:00", "2026-11-01T17:00", "2026-11-02T17:00"]);
    }
  });

  it("ends on the same occurrence for everybody", () => {
    // Daily at 02:00Z, which is 19:00 the day before in Los Angeles. Until
    // 2 August, in Los Angeles: the last is 19:00 on the 2nd, 02:00Z the 3rd.
    const rule = {
      start: "2026-07-31T02:00:00.000Z",
      end: "2026-07-31T03:00:00.000Z",
      recurrence: { freq: "daily", until: "2026-08-02", zone: LA },
    };
    const zone = recurrenceZone(rule, undefined, "Asia/Tokyo");
    expect(
      starts(expandSpanOccurrences(rule, at("2026-07-30Z"), at("2026-08-10Z"), 20, zone)),
    ).toEqual(["2026-07-31T02:00", "2026-08-01T02:00", "2026-08-02T02:00", "2026-08-03T02:00"]);
  });

  it("takes the pin, then the rule's zone, then the workspace's, then UTC", () => {
    const noZone = { ...daily, recurrence: { freq: "daily" } };
    expect(recurrenceZone(daily, "Europe/Paris", "Asia/Tokyo")).toBe("Europe/Paris");
    expect(recurrenceZone(daily, undefined, "Asia/Tokyo")).toBe(LA);
    expect(recurrenceZone(noZone, undefined, "Asia/Tokyo")).toBe("Asia/Tokyo");
    expect(recurrenceZone(noZone, undefined, undefined)).toBe("UTC");
    expect(
      recurrenceZone({ ...daily, recurrence: { freq: "daily", zone: "Not/AZone" } }, "", null),
    ).toBe("UTC");
  });
});

describe("a month without the day takes its last (#395)", () => {
  const span = (start: string, freq: string) => ({
    start,
    end: start.replace("T17:00", "T18:00"),
    recurrence: { freq },
  });
  const days = (occurrences: { start: Date }[]) =>
    occurrences.map((occurrence) => occurrence.start.toISOString().slice(0, 10));

  it("goes back to the 31st when the month has one", () => {
    const monthly = span("2026-01-31T17:00:00.000Z", "monthly");
    expect(
      days(expandSpanOccurrences(monthly, at("2026-01-01Z"), at("2026-06-30T23:59Z"), 12)),
    ).toEqual(["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30", "2026-05-31", "2026-06-30"]);
  });

  it("keeps 29 February for leap years and the 28th between them", () => {
    const yearly = span("2024-02-29T17:00:00.000Z", "yearly");
    expect(days(expandSpanOccurrences(yearly, at("2024-01-01Z"), at("2028-12-31Z"), 12))).toEqual([
      "2024-02-29",
      "2025-02-28",
      "2026-02-28",
      "2027-02-28",
      "2028-02-29",
    ]);
  });

  it("works each occurrence out from the start, so a clamp is never carried", () => {
    expect(occurrenceWall("2026-01-31T09:00", "monthly", 1, 1)).toBe("2026-02-28T09:00");
    expect(occurrenceWall("2026-01-31T09:00", "monthly", 1, 2)).toBe("2026-03-31T09:00");
    expect(occurrenceWall("2026-01-31T09:00", "monthly", 2, 2)).toBe("2026-05-31T09:00");
    expect(occurrenceWall("2026-12-31T09:00", "monthly", 1, 2)).toBe("2027-02-28T09:00");
    expect(occurrenceWall("2026-03-30T09:00", "weekly", 1, 1)).toBe("2026-04-06T09:00");
  });
});

describe("an event begun long ago still reaches this month", () => {
  it("does not run out of steps before the range", () => {
    // Daily since 2020: over two thousand occurrences before November 2026,
    // and the loop gives up after a thousand. It used to count them from the
    // first occurrence, so the calendar drew nothing.
    const old = {
      start: "2020-01-01T16:00:00.000Z",
      end: "2020-01-01T17:00:00.000Z",
      recurrence: { freq: "daily", zone: LA },
    };
    const november = expandSpanOccurrences(old, at("2026-11-01Z"), at("2026-11-30T23:59Z"), 62, LA);
    expect(november).toHaveLength(30);
    expect(starts(november).slice(0, 2)).toEqual(["2026-11-01T16:00", "2026-11-02T16:00"]);
    // Monthly on the 31st since 2020 lands on the right days too.
    const monthly = {
      ...old,
      start: "2020-01-31T17:00:00.000Z",
      end: "2020-01-31T18:00:00.000Z",
      recurrence: { freq: "monthly", zone: "UTC" },
    };
    const feb = expandSpanOccurrences(
      monthly,
      at("2027-02-01Z"),
      at("2027-03-31T23:59Z"),
      5,
      "UTC",
    );
    expect(starts(feb)).toEqual(["2027-02-28T17:00", "2027-03-31T17:00"]);
  });
});
