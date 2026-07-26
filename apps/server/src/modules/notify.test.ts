import { describe, expect, it } from "vitest";
import { shouldEmail, utcDayStart } from "./notify";

describe("notification email policy (B24, legacy notificationEmail)", () => {
  it("info/success email only when the user is not connected", () => {
    expect(shouldEmail("info", false)).toBe(true);
    expect(shouldEmail("info", true)).toBe(false);
    expect(shouldEmail("success", true)).toBe(false);
  });

  it("criticals always email, connected or not", () => {
    expect(shouldEmail("critical", true)).toBe(true);
    expect(shouldEmail("critical", false)).toBe(true);
  });
});

describe("same-day dedup window (legacy tooOften)", () => {
  it("uses the UTC day boundary", () => {
    expect(utcDayStart(new Date("2026-07-26T23:59:59Z")).toISOString()).toBe(
      "2026-07-26T00:00:00.000Z",
    );
    expect(utcDayStart(new Date("2026-07-26T00:00:01Z")).toISOString()).toBe(
      "2026-07-26T00:00:00.000Z",
    );
  });
});
