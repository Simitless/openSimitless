import { describe, expect, it } from "vitest";
import {
  instantToWall,
  isValidZone,
  localZone,
  sameClock,
  wallToInstant,
  zoneAbbrev,
  zoneOffsetMinutes,
} from "./zone.js";

/** Shorthand: the instant a zone's clock reads `wall`, as an ISO string. */
function iso(wall: string, zone: string): string {
  return wallToInstant(wall, zone)?.toISOString() ?? "null";
}

describe("zoneOffsetMinutes", () => {
  it("reads a zone's offset at an instant, east positive", () => {
    const summer = new Date("2026-08-04T12:00:00Z");
    const winter = new Date("2026-01-04T12:00:00Z");
    expect(zoneOffsetMinutes(summer, "UTC")).toBe(0);
    expect(zoneOffsetMinutes(summer, "Europe/Paris")).toBe(120);
    expect(zoneOffsetMinutes(winter, "Europe/Paris")).toBe(60);
    expect(zoneOffsetMinutes(summer, "America/New_York")).toBe(-240);
    expect(zoneOffsetMinutes(winter, "America/New_York")).toBe(-300);
  });

  it("handles zones that are not a whole number of hours from UTC", () => {
    const at = new Date("2026-08-04T12:00:00Z");
    expect(zoneOffsetMinutes(at, "Asia/Kolkata")).toBe(330);
    expect(zoneOffsetMinutes(at, "Pacific/Chatham")).toBe(765);
  });

  it("follows the southern hemisphere's inverted summer", () => {
    expect(zoneOffsetMinutes(new Date("2026-01-04T12:00:00Z"), "Australia/Sydney")).toBe(660);
    expect(zoneOffsetMinutes(new Date("2026-08-04T12:00:00Z"), "Australia/Sydney")).toBe(600);
  });

  it("is not thrown off by sub-second instants", () => {
    // `formatToParts` drops milliseconds; a naive subtraction would report a
    // fractional offset here instead of a whole number of minutes.
    expect(zoneOffsetMinutes(new Date("2026-08-04T12:00:00.750Z"), "Europe/Paris")).toBe(120);
  });
});

describe("instantToWall", () => {
  it("renders the clock a zone shows at an instant", () => {
    const at = new Date("2026-08-04T12:00:00Z");
    expect(instantToWall(at, "UTC")).toBe("2026-08-04T12:00");
    expect(instantToWall(at, "Europe/Paris")).toBe("2026-08-04T14:00");
    expect(instantToWall(at, "Asia/Kolkata")).toBe("2026-08-04T17:30");
  });

  it("crosses the date line — the same instant is a different day", () => {
    const at = new Date("2026-08-04T22:00:00Z");
    expect(instantToWall(at, "America/Los_Angeles")).toBe("2026-08-04T15:00");
    expect(instantToWall(at, "Australia/Sydney")).toBe("2026-08-05T08:00");
  });

  it("pads single digits so the string is always input-shaped", () => {
    expect(instantToWall(new Date("2026-01-02T03:04:00Z"), "UTC")).toBe("2026-01-02T03:04");
  });
});

describe("wallToInstant", () => {
  it("resolves an unambiguous wall clock", () => {
    expect(iso("2026-08-04T14:00", "Europe/Paris")).toBe("2026-08-04T12:00:00.000Z");
    expect(iso("2026-01-04T13:00", "Europe/Paris")).toBe("2026-01-04T12:00:00.000Z");
    expect(iso("2026-08-04T17:30", "Asia/Kolkata")).toBe("2026-08-04T12:00:00.000Z");
  });

  it("round-trips against instantToWall in every sampled zone", () => {
    const zones = [
      "UTC",
      "Europe/Paris",
      "America/New_York",
      "Asia/Kolkata",
      "Australia/Sydney",
      "Pacific/Chatham",
    ];
    for (const zone of zones) {
      for (const at of ["2026-08-04T12:00:00Z", "2026-01-04T12:00:00Z", "2026-06-15T23:45:00Z"]) {
        const instant = new Date(at);
        const wall = instantToWall(instant, zone);
        expect(`${zone} ${at} ${iso(wall, zone)}`).toBe(`${zone} ${at} ${instant.toISOString()}`);
      }
    }
  });

  it("rejects anything that is not a wall clock", () => {
    expect(wallToInstant("", "UTC")).toBeNull();
    expect(wallToInstant("2026-08-04", "UTC")).toBeNull();
    expect(wallToInstant("14:00", "UTC")).toBeNull();
    expect(wallToInstant("2026-08-04T12:00:00Z", "UTC")).toBeNull();
    expect(wallToInstant("not a date", "UTC")).toBeNull();
  });

  it("accepts optional seconds", () => {
    expect(iso("2026-08-04T14:00:30", "Europe/Paris")).toBe("2026-08-04T12:00:30.000Z");
  });

  // Europe/Paris springs forward at 01:00Z on 2026-03-29: 02:00 becomes 03:00,
  // so no clock there ever reads 02:30 that day.
  it("resolves a spring-forward gap forward, as moment did", () => {
    const instant = wallToInstant("2026-03-29T02:30", "Europe/Paris");
    expect(instant?.toISOString()).toBe("2026-03-29T01:30:00.000Z");
    // Read back, the wall time has moved past the gap rather than vanished.
    expect(instantToWall(instant!, "Europe/Paris")).toBe("2026-03-29T03:30");
  });

  // Europe/Paris falls back at 01:00Z on 2026-10-25: 03:00 becomes 02:00, so
  // 02:30 happens twice — at 00:30Z (+02:00) and again at 01:30Z (+01:00).
  it("resolves a fall-back overlap to the first of the two", () => {
    expect(iso("2026-10-25T02:30", "Europe/Paris")).toBe("2026-10-25T00:30:00.000Z");
    // Both readings are real; we commit to the earlier one.
    expect(instantToWall(new Date("2026-10-25T00:30:00Z"), "Europe/Paris")).toBe(
      "2026-10-25T02:30",
    );
    expect(instantToWall(new Date("2026-10-25T01:30:00Z"), "Europe/Paris")).toBe(
      "2026-10-25T02:30",
    );
  });

  it("handles the southern hemisphere's transitions, which run the other way", () => {
    // Sydney falls back 2026-04-05 03:00 → 02:00 (at 16:00Z on the 4th), so
    // 02:30 happens at +11:00 first and +10:00 second.
    expect(iso("2026-04-05T02:30", "Australia/Sydney")).toBe("2026-04-04T15:30:00.000Z");
    // Sydney springs forward 2026-10-04 02:00 → 03:00, so 02:30 does not exist.
    const gap = wallToInstant("2026-10-04T02:30", "Australia/Sydney");
    expect(instantToWall(gap!, "Australia/Sydney")).toBe("2026-10-04T03:30");
  });

  it("is stable across a zone with no DST at all", () => {
    expect(iso("2026-03-29T02:30", "Asia/Kolkata")).toBe("2026-03-28T21:00:00.000Z");
    expect(iso("2026-10-25T02:30", "Asia/Kolkata")).toBe("2026-10-24T21:00:00.000Z");
  });
});

describe("isValidZone / localZone", () => {
  it("accepts IANA names and refuses the rest", () => {
    expect(isValidZone("Europe/Paris")).toBe(true);
    expect(isValidZone("UTC")).toBe(true);
    expect(isValidZone("Not/AZone")).toBe(false);
    expect(isValidZone("")).toBe(false);
    expect(isValidZone("GMT+2")).toBe(false);
  });

  it("reports a zone this runtime can actually format in", () => {
    expect(isValidZone(localZone())).toBe(true);
  });
});

describe("zoneAbbrev", () => {
  it("names the zone as it stands at that instant", () => {
    expect(zoneAbbrev(new Date("2026-08-04T12:00:00Z"), "UTC")).toBe("UTC");
    // Summer and winter differ — the label tracks the offset in force.
    const summer = zoneAbbrev(new Date("2026-08-04T12:00:00Z"), "America/New_York");
    const winter = zoneAbbrev(new Date("2026-01-04T12:00:00Z"), "America/New_York");
    expect(summer).not.toBe(winter);
  });
});

describe("sameClock", () => {
  it("treats different names for the same clock as the same", () => {
    // Legacy's `sameZones` compared strings and carried a TODO for exactly
    // this: it warned people their zone differed when the readings matched.
    expect(sameClock("Europe/Paris", "Europe/Brussels", new Date("2026-08-04T12:00:00Z"))).toBe(
      true,
    );
    expect(sameClock("Europe/Paris", "Europe/Paris")).toBe(true);
  });

  it("separates zones that genuinely read differently", () => {
    const at = new Date("2026-08-04T12:00:00Z");
    expect(sameClock("Europe/Paris", "Europe/London", at)).toBe(false);
    expect(sameClock("UTC", "Asia/Kolkata", at)).toBe(false);
  });

  it("is false rather than throwing for a zone that does not exist", () => {
    expect(sameClock("Europe/Paris", "Not/AZone")).toBe(false);
  });
});
