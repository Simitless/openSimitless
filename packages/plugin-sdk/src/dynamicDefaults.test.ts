import { describe, expect, it } from "vitest";
import { dynamicDefaultsOf, isDynamicDefault, resolveDefault } from "./dynamicDefaults.js";

const USER = "usr_01m7bhnnnmer79r6m8pt8crgv7";
// Twenty past three in the morning UTC on the 16th — still the 15th, at
// 19:20, in Vancouver.
const now = new Date("2026-11-16T03:20:45.678Z");
const utc = { now, zone: "UTC", userId: USER };
const vancouver = { now, zone: "America/Vancouver", userId: USER };

describe("which defaults are dynamic", () => {
  it("is per kind: the same word on a text field is the word", () => {
    expect(isDynamicDefault("date", "today")).toBe(true);
    expect(isDynamicDefault("text", "today")).toBe(false);
    expect(isDynamicDefault("userselect", "current")).toBe(true);
    expect(isDynamicDefault("date", "current")).toBe(false);
    expect(isDynamicDefault("date", "2026-01-01")).toBe(false);
    expect(isDynamicDefault("date", 3)).toBe(false);
  });

  it("offers nothing for a kind that has none", () => {
    expect(dynamicDefaultsOf("number")).toEqual([]);
    expect(dynamicDefaultsOf("date")).toEqual(["today", "yesterday", "tomorrow"]);
  });
});

describe("resolveDefault", () => {
  it("leaves a fixed default alone", () => {
    expect(resolveDefault("date", "2026-01-01", utc)).toBe("2026-01-01");
    expect(resolveDefault("text", "today", utc)).toBe("today");
    expect(resolveDefault("number", 4, utc)).toBe(4);
  });

  it("reads today off the calendar of whoever is asking", () => {
    expect(resolveDefault("date", "today", utc)).toBe("2026-11-16");
    expect(resolveDefault("date", "today", vancouver)).toBe("2026-11-15");
    expect(resolveDefault("date", "yesterday", vancouver)).toBe("2026-11-14");
    expect(resolveDefault("date", "tomorrow", vancouver)).toBe("2026-11-16");
  });

  it("crosses a month and a year as dates do", () => {
    const newYearsEve = { ...utc, now: new Date("2026-12-31T12:00:00.000Z") };
    expect(resolveDefault("date", "tomorrow", newYearsEve)).toBe("2027-01-01");
    const marchFirst = { ...utc, now: new Date("2028-03-01T12:00:00.000Z") };
    expect(resolveDefault("date", "yesterday", marchFirst)).toBe("2028-02-29");
  });

  it("is a day later by the calendar across a clock change, not 24 hours later", () => {
    // Half past midnight on the Sunday the clocks go back in Paris, which is
    // a 25-hour day: 24 hours on is 23:30 that same Sunday.
    const beforeFallBack = {
      ...utc,
      zone: "Europe/Paris",
      now: new Date("2026-10-24T22:30:00.000Z"),
    };
    expect(resolveDefault("date", "today", beforeFallBack)).toBe("2026-10-25");
    expect(resolveDefault("date", "tomorrow", beforeFallBack)).toBe("2026-10-26");
  });

  it("gives a moment to the minute, as an instant", () => {
    expect(resolveDefault("datetime", "now", utc)).toBe("2026-11-16T03:20:00.000Z");
    expect(resolveDefault("datetime", "now", vancouver)).toBe("2026-11-16T03:20:00.000Z");
    expect(resolveDefault("datetime", "yesterday", utc)).toBe("2026-11-15T03:20:00.000Z");
    expect(resolveDefault("datetime", "tomorrow", utc)).toBe("2026-11-17T03:20:00.000Z");
  });

  it("names the person making the record, in the shape the kind stores", () => {
    expect(resolveDefault("userselect", "current", utc)).toBe(USER);
    expect(resolveDefault("userstags", "current", utc)).toEqual([USER]);
  });

  it("comes to nothing when nobody is signed in", () => {
    expect(resolveDefault("userselect", "current", { ...utc, userId: null })).toBeUndefined();
    expect(resolveDefault("userstags", "current", { now, zone: "UTC" })).toBeUndefined();
  });
});
