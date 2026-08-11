import { describe, expect, it } from "vitest";
import { seriesDates, splitExactly } from "./series";

/**
 * The two ways a schedule silently lies: month arithmetic through Date
 * drifting past short months, and per-line rounding losing a cent. Each
 * test here is one of those lies not happening.
 */

describe("seriesDates", () => {
  it("anchors month steps to the start day, clamping short months", () => {
    expect(seriesDates("2026-01-31", "month", 4)).toEqual([
      "2026-01-31",
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
    ]);
  });

  it("knows February in a leap year", () => {
    expect(seriesDates("2024-01-31", "month", 2)).toEqual(["2024-01-31", "2024-02-29"]);
    expect(seriesDates("2024-02-29", "year", 2)).toEqual(["2024-02-29", "2025-02-28"]);
  });

  it("steps weeks across a year boundary", () => {
    expect(seriesDates("2026-12-28", "week", 2)).toEqual(["2026-12-28", "2027-01-04"]);
  });

  it("steps days across a month boundary", () => {
    expect(seriesDates("2026-04-29", "day", 3)).toEqual(["2026-04-29", "2026-04-30", "2026-05-01"]);
  });

  it("accepts a datetime by reading its date part, refuses non-dates", () => {
    expect(seriesDates("2026-01-15T10:00:00.000Z", "month", 1)).toEqual(["2026-01-15"]);
    expect(seriesDates("soon", "month", 1)).toBeNull();
    expect(seriesDates("2026-02-30", "month", 1)).toBeNull();
  });
});

describe("splitExactly", () => {
  it("distributes the remainder to the first lines, one unit each", () => {
    expect(splitExactly("100.00", 3)).toEqual(["33.34", "33.33", "33.33"]);
    expect(splitExactly("100", 3)).toEqual(["34", "33", "33"]);
    expect(splitExactly("0.01", 3)).toEqual(["0.01", "0.00", "0.00"]);
  });

  it("keeps the sign on every non-zero line", () => {
    expect(splitExactly("-100.00", 3)).toEqual(["-33.34", "-33.33", "-33.33"]);
  });

  it("lines sum back to the total exactly", () => {
    const parts = splitExactly("1234.56", 7);
    expect(parts).not.toBeNull();
    const cents = parts!.reduce((sum, part) => sum + BigInt(part.replace(/[.-]/g, "")), 0n);
    expect(cents).toBe(123456n);
  });

  it("refuses what is not a plain decimal", () => {
    expect(splitExactly("1e5", 3)).toBeNull();
    expect(splitExactly("", 3)).toBeNull();
    expect(splitExactly("100", 0)).toBeNull();
  });
});
