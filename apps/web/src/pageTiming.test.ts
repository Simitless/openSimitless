import { describe, expect, it } from "vitest";
import { beaconFrom } from "./pageTiming";

/** A navigation entry with the marks a real one carries, in milliseconds. */
const entry = (over: Partial<PerformanceNavigationTiming> = {}) =>
  ({
    domainLookupStart: 5,
    domainLookupEnd: 25,
    responseStart: 120,
    responseEnd: 300,
    domComplete: 800,
    loadEventEnd: 950,
    ...over,
  }) as Partial<PerformanceNavigationTiming>;

describe("beaconFrom", () => {
  it("measures each phase as a span, not as a raw mark", () => {
    const beacon = beaconFrom(entry(), "/account");
    expect(beacon).toMatchObject({
      path: "/account",
      ttfbMs: 120,
      dnsMs: 20, // 25 - 5, not 25
      responseMs: 180, // 300 - 120
      domCompleteMs: 800,
      loadCompleteMs: 950,
    });
  });

  it("omits a phase that did not happen rather than reporting zero", () => {
    // A cached response never touches DNS, so both marks are 0. Subtracting
    // them would say "0 ms of DNS", which reads as instant rather than absent —
    // and a zero in the archive drags the percentile for everybody.
    const beacon = beaconFrom(entry({ domainLookupStart: 0, domainLookupEnd: 0 }), "/");
    expect(beacon?.dnsMs).toBeUndefined();
    expect(beacon?.ttfbMs).toBe(120);
  });

  it("refuses a span whose end precedes its start", () => {
    const beacon = beaconFrom(entry({ responseEnd: 10, responseStart: 120 }), "/");
    expect(beacon?.responseMs).toBeUndefined();
  });

  it("rounds the browser's sub-millisecond floats", () => {
    const beacon = beaconFrom(entry({ responseStart: 120.6 }), "/");
    expect(beacon?.ttfbMs).toBe(121);
  });

  it("carries the connection information when the browser offers it", () => {
    const beacon = beaconFrom(entry(), "/", { effectiveType: "4g", downlink: 8.5, rtt: 55 });
    expect(beacon).toMatchObject({ effectiveType: "4g", downlinkMbps: 8.5, rttMs: 55 });
  });

  it("works without connection information at all", () => {
    // Safari and Firefox do not ship navigator.connection; the timings are
    // still worth having, so a missing API must not drop the whole beacon.
    const beacon = beaconFrom(entry(), "/");
    expect(beacon?.effectiveType).toBeUndefined();
    expect(beacon?.loadCompleteMs).toBe(950);
  });

  it("sends nothing when there is nothing to send", () => {
    expect(beaconFrom(undefined, "/")).toBeNull();
    // Every mark zero: the page is still loading, so `loadEventEnd` has not been
    // set. Reporting now would claim a 0 ms load for the exact metric this
    // exists to collect.
    expect(
      beaconFrom(
        {
          domainLookupStart: 0,
          domainLookupEnd: 0,
          responseStart: 0,
          responseEnd: 0,
          domComplete: 0,
          loadEventEnd: 0,
        } as Partial<PerformanceNavigationTiming>,
        "/",
      ),
    ).toBeNull();
  });

  it("drops undefined keys instead of sending them", () => {
    const beacon = beaconFrom(entry({ domainLookupStart: 0, domainLookupEnd: 0 }), "/");
    expect(Object.hasOwn(beacon as object, "dnsMs")).toBe(false);
  });
});
