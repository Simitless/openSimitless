import { describe, expect, it } from "vitest";
import { isDue } from "./scheduler";

const at = (iso: string) => new Date(iso).getTime();

describe("scheduled workflows: isDue (M20 cron trigger)", () => {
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
    expect(isDue("99 99 * * *", at("2026-07-15T08:00:00"), at("2026-07-15T23:00:00"))).toBe(false);
  });
});
