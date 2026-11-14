import { describe, expect, it } from "vitest";
import { percentile, reportByRoute, routePattern, summarize } from "./pageTimings";

describe("routePattern", () => {
  it("masks typed ids so a timing names a screen, not somebody's data", () => {
    expect(routePattern("/w/ws_01h4abcdefghjkmnpqrstv/a/app_01h4abcdefghjkmnpqrstv")).toBe(
      "/w/:id/a/:id",
    );
    expect(routePattern("/w/ws_01h4abcdefghjkmnpqrstv/entry/rec_01h4abcdefghjkmnpqrstv")).toBe(
      "/w/:id/entry/:id",
    );
  });

  it("masks share tokens and uuids too", () => {
    // Public routes carry opaque secrets rather than typed ids; a share token
    // in the archive would be a working credential sitting in a log table.
    expect(routePattern("/p/AbCdEf0123456789xyz")).toBe("/p/:id");
    expect(routePattern("/invite/550e8400-e29b-41d4-a716-446655440000")).toBe("/invite/:id");
  });

  it("keeps the screen names that make a report readable", () => {
    expect(routePattern("/account")).toBe("/account");
    expect(routePattern("/admin")).toBe("/admin");
    expect(routePattern("/notifications")).toBe("/notifications");
    expect(routePattern("/")).toBe("/");
  });

  it("drops the query string and fragment", () => {
    // `?entry=rec_…` is the popup editor's mechanism — an id by another route.
    expect(routePattern("/w/ws_01h4abcdefghjkmnpqrstv?entry=rec_01h4abcdefghjkmnp")).toBe("/w/:id");
    expect(routePattern("/account#sessions")).toBe("/account");
  });

  it("masks anything unfamiliar rather than storing it", () => {
    // The rule has to fail safe: an id format this regex has never seen must
    // not end up in the table verbatim just because it did not match.
    expect(routePattern("/x/a-very-long-slug-that-is-somebodys-data-here")).toBe("/x/:id");
    expect(routePattern("/order/1234567")).toBe("/order/:id");
  });

  it("masks a workspace, app, table or dashboard by position, since they are names now", () => {
    // `acme` and `crm` are short lowercase words — indistinguishable from a
    // route word by looking, and exactly what must not be archived.
    expect(routePattern("/w/acme")).toBe("/w/:id");
    expect(routePattern("/w/acme/settings")).toBe("/w/:id/settings");
    expect(routePattern("/w/acme/a/crm/t/projects")).toBe("/w/:id/a/:id/t/:id");
    expect(routePattern("/w/acme/a/crm/dashboards/sales")).toBe("/w/:id/a/:id/dashboards/:id");
    expect(routePattern("/w/acme/a/crm/dashboards")).toBe("/w/:id/a/:id/dashboards");
    expect(routePattern("/w/acme/a/crm/workflows")).toBe("/w/:id/a/:id/workflows");
  });

  it("bounds the depth", () => {
    expect(routePattern(`/${Array(20).fill("seg").join("/")}`).split("/").length - 1).toBe(8);
  });
});

describe("percentile", () => {
  it("returns a value somebody actually measured", () => {
    const values = [10, 20, 30, 40, 100];
    // Nearest-rank: p95 of five samples is the fifth, not an interpolation
    // between the fourth and fifth that no browser ever reported.
    expect(percentile(values, 0.95)).toBe(100);
    expect(percentile(values, 0.5)).toBe(30);
  });

  it("has no answer for no samples", () => {
    expect(percentile([], 0.5)).toBeNull();
  });

  it("clamps rather than running off either end", () => {
    expect(percentile([5], 0)).toBe(5);
    expect(percentile([5], 1)).toBe(5);
  });
});

describe("summarize", () => {
  it("ignores metrics the browser did not report", () => {
    // A null is "this browser does not expose it", not "it took 0 ms". Counting
    // it as zero would drag every percentile toward a number nobody waited.
    const summary = summarize([100, null, 200, null, 300]);
    expect(summary.count).toBe(3);
    expect(summary.p50).toBe(200);
  });

  it("reports nothing when nothing was measured", () => {
    expect(summarize([null, null])).toEqual({ p50: null, p75: null, p95: null, count: 0 });
  });
});

describe("reportByRoute", () => {
  const row = (route: string, loadCompleteMs: number | null) => ({
    route,
    userId: null,
    ttfbMs: 10,
    dnsMs: null,
    responseMs: 20,
    domCompleteMs: loadCompleteMs === null ? null : loadCompleteMs - 5,
    loadCompleteMs,
  });

  it("puts the slowest route first", () => {
    const report = reportByRoute([
      row("/fast", 100),
      row("/fast", 120),
      row("/slow", 2000),
      row("/slow", 2500),
    ]);
    expect(report.map((entry) => entry.route)).toEqual(["/slow", "/fast"]);
    expect(report[0]?.samples).toBe(2);
    expect(report[0]?.metrics.loadCompleteMs.p95).toBe(2500);
  });

  it("sorts an unmeasured route last, not first", () => {
    // `null` means unknown. Treating it as larger than every real number would
    // pin a route nobody has timed to the top of a "slowest pages" list.
    const report = reportByRoute([row("/unknown", null), row("/slow", 900)]);
    expect(report[0]?.route).toBe("/slow");
  });

  it("summarizes every metric, not only the one it ranks by", () => {
    const report = reportByRoute([row("/a", 100)]);
    expect(report[0]?.metrics.ttfbMs.p50).toBe(10);
    expect(report[0]?.metrics.dnsMs.count).toBe(0);
  });
});
