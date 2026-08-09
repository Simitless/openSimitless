import { describe, expect, it } from "vitest";
import { dayOf, monthStart } from "./egress";

/**
 * The day a byte is counted against.
 *
 * UTC, deliberately and everywhere: a bandwidth figure exists to be held next
 * to a hosting invoice, and hosting invoices are not in the reader's local
 * time zone. A server in Auckland bucketing by local midnight would report a
 * month that no bill agrees with, and the disagreement would be a day's worth
 * of traffic at each end — invisible until somebody reconciled it.
 */
describe("which day bytes are counted against", () => {
  it("is the UTC day", () => {
    expect(dayOf(new Date("2026-08-09T00:00:00Z"))).toBe("2026-08-09");
    expect(dayOf(new Date("2026-08-09T23:59:59Z"))).toBe("2026-08-09");
  });

  it("does not follow a local midnight", () => {
    // 2026-08-09 11:30 UTC is already the 10th in Auckland (UTC+12). It is
    // still the 9th here, and the bill agrees.
    expect(dayOf(new Date("2026-08-09T11:30:00Z"))).toBe("2026-08-09");
    // And the reverse: late UTC on the 9th is still the 9th, though it is the
    // 8th in Honolulu.
    expect(dayOf(new Date("2026-08-09T22:00:00Z"))).toBe("2026-08-09");
  });

  it("sorts as text, which is what the day queries rely on", () => {
    // The column is text and the retention prune, the month window and the
    // ordering all compare it with `<`. That only works because the format is
    // zero-padded and big-endian.
    const days = ["2026-10-01", "2026-09-30", "2026-01-02", "2025-12-31"].sort();
    expect(days).toEqual(["2025-12-31", "2026-01-02", "2026-09-30", "2026-10-01"]);
    expect(dayOf(new Date("2026-01-02T00:00:00Z"))).toBe("2026-01-02");
  });
});

describe("the month window", () => {
  it("starts on the first, in UTC", () => {
    expect(monthStart(new Date("2026-08-09T13:00:00Z"))).toBe("2026-08-01");
    expect(monthStart(new Date("2026-01-31T23:59:59Z"))).toBe("2026-01-01");
  });

  it("is a day string the range query can compare against", () => {
    // `bandwidthOf(ws, monthStart(), dayOf())` is the month-to-date query, so
    // the two have to produce the same shape.
    const now = new Date("2026-12-25T06:00:00Z");
    expect(monthStart(now) <= dayOf(now)).toBe(true);
    expect(monthStart(now)).toHaveLength(dayOf(now).length);
  });
});
