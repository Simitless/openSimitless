import { describe, expect, it } from "vitest";
import { expandSpanOccurrences } from "./client";

const range = (from: string, to: string) => [new Date(from), new Date(to)] as const;

describe("expandSpanOccurrences (M14b recurrence)", () => {
  const span = { start: "2026-07-01T09:00", end: "2026-07-01T10:00" };

  it("yields a plain span once when it overlaps the range", () => {
    const [from, to] = range("2026-07-01T00:00", "2026-07-31T23:59");
    expect(expandSpanOccurrences(span, from, to)).toHaveLength(1);
    const [before, beforeEnd] = range("2026-08-01T00:00", "2026-08-31T23:59");
    expect(expandSpanOccurrences(span, before, beforeEnd)).toHaveLength(0);
  });

  it("expands weekly recurrence within the range", () => {
    const recurring = { ...span, recurrence: { freq: "weekly" } };
    const [from, to] = range("2026-07-01T00:00", "2026-07-31T23:59");
    const occurrences = expandSpanOccurrences(recurring, from, to);
    expect(occurrences.map((o) => o.start.getDate())).toEqual([1, 8, 15, 22, 29]);
    // Duration is preserved on every occurrence.
    expect(occurrences[1]!.end.getTime() - occurrences[1]!.start.getTime()).toBe(3_600_000);
  });

  it("honours interval and until", () => {
    const recurring = {
      ...span,
      recurrence: { freq: "daily", interval: 10, until: "2026-07-21" },
    };
    const [from, to] = range("2026-07-01T00:00", "2026-08-31T23:59");
    expect(expandSpanOccurrences(recurring, from, to).map((o) => o.start.getDate())).toEqual([
      1, 11, 21,
    ]);
  });

  it("expands monthly recurrence across the range only", () => {
    const recurring = { ...span, recurrence: { freq: "monthly" } };
    const [from, to] = range("2026-09-01T00:00", "2026-10-31T23:59");
    const occurrences = expandSpanOccurrences(recurring, from, to);
    expect(occurrences.map((o) => [o.start.getMonth() + 1, o.start.getDate()])).toEqual([
      [9, 1],
      [10, 1],
    ]);
  });

  it("ignores malformed values", () => {
    const [from, to] = range("2026-07-01T00:00", "2026-07-31T23:59");
    expect(expandSpanOccurrences(null, from, to)).toEqual([]);
    expect(expandSpanOccurrences("2026-07-01", from, to)).toEqual([]);
    expect(expandSpanOccurrences({ start: "garbage" }, from, to)).toEqual([]);
  });
});
