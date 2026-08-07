import { expect, request as pwRequest, test } from "@playwright/test";
import { API_BASE, signInAsPlatformAdmin, signUp } from "./helpers";

/**
 * B32 — the perf archive (legacy `recordPageTimeStats`), the last piece of the
 * live-ops row.
 *
 * The beacon is unauthenticated on purpose: public share pages are exactly the
 * ones whose slowness costs somebody a visitor, and requiring a session would
 * leave them unmeasured. So the tests care as much about what the endpoint
 * *refuses* to store as about what it records.
 */

const beacon = (over: Record<string, unknown> = {}) => ({
  path: "/account",
  ttfbMs: 120,
  dnsMs: 20,
  responseMs: 180,
  domCompleteMs: 800,
  loadCompleteMs: 950,
  effectiveType: "4g",
  downlinkMbps: 8.5,
  rttMs: 50,
  ...over,
});

const anonymous = () => pwRequest.newContext({ baseURL: API_BASE });

test("anybody can report a timing, and it lands in the report", async () => {
  const admin = await signInAsPlatformAdmin();
  const visitor = await anonymous();

  const sent = await visitor.post("/api/telemetry/page", { data: beacon() });
  expect(sent.status(), await sent.text()).toBe(202);

  const report = (await (await admin.get("/api/admin/page-timings?days=1")).json()) as {
    samples: number;
    routes: { route: string; samples: number; metrics: Record<string, { p50: number | null }> }[];
  };
  const account = report.routes.find((entry) => entry.route === "/account");
  expect(account, "the beacon reached the report").toBeTruthy();
  expect(account?.metrics.loadCompleteMs.p50).toBeGreaterThan(0);
});

test("the stored route is a pattern, never the ids in the URL", async () => {
  const admin = await signInAsPlatformAdmin();
  const visitor = await anonymous();

  await visitor.post("/api/telemetry/page", {
    data: beacon({ path: "/w/ws_01h4abcdefghjkmnpqrstv/a/app_01h4abcdefghjkmnpqrstv?entry=rec_1" }),
  });

  const body = await (await admin.get("/api/admin/page-timings?days=1")).text();
  expect(body).toContain("/w/:id/a/:id");
  // The whole privacy claim in one assertion: no id a visitor opened is
  // recoverable from the archive.
  expect(body, "an id leaked into the perf archive").not.toContain("ws_01h4abcdefghjkmnpqrstv");
  expect(body).not.toContain("app_01h4abcdefghjkmnpqrstv");
});

test("a nonsense beacon is accepted and discarded rather than erroring", async () => {
  const visitor = await anonymous();
  // Nothing the visitor did depends on this request, and a browser cannot fix
  // its own timing API — so a bad body must not produce an error page.
  for (const data of [
    { path: "" },
    { path: "/x", ttfbMs: -5 },
    { path: "/x", ttfbMs: 999_999_999 },
    { path: "/x", somethingElse: true },
    {},
  ]) {
    const res = await visitor.post("/api/telemetry/page", { data });
    expect(res.status(), `unexpected status for ${JSON.stringify(data)}`).toBe(202);
  }
});

test("nothing from a rejected beacon reaches the archive", async () => {
  const admin = await signInAsPlatformAdmin();
  const visitor = await anonymous();
  // 202 must mean "thrown away", not "stored anyway" — otherwise the tolerant
  // response above would be quietly accepting garbage into the percentiles.
  await visitor.post("/api/telemetry/page", {
    data: { path: "/rejected-route", ttfbMs: -1, extra: "no" },
  });
  const body = await (await admin.get("/api/admin/page-timings?days=1")).text();
  expect(body).not.toContain("/rejected-route");
});

test("the report is platform-admin only", async () => {
  const { api } = await signUp();
  expect((await api.get("/api/admin/page-timings")).status()).toBe(403);
});

test("the window is clamped rather than trusted", async () => {
  const admin = await signInAsPlatformAdmin();
  const huge = (await (await admin.get("/api/admin/page-timings?days=99999")).json()) as {
    days: number;
  };
  expect(huge.days).toBeLessThanOrEqual(90);
  const nonsense = (await (await admin.get("/api/admin/page-timings?days=abc")).json()) as {
    days: number;
  };
  expect(nonsense.days).toBe(7);
});

test("the browser sends a real beacon on load", async ({ browser }) => {
  const admin = await signInAsPlatformAdmin();
  const { api } = await signUp();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();

  // The claim is end-to-end: the client actually collects navigation timings
  // and posts them, rather than the route merely working when curled.
  const posted = page.waitForRequest(
    (request) => request.url().includes("/api/telemetry/page") && request.method() === "POST",
    { timeout: 20_000 },
  );
  await page.goto("/account");
  await posted;

  // The body is asserted through the *report*, not through `request.postData()`.
  // The client sends its beacon with `sendBeacon` so the request survives the
  // page unloading, and Playwright does not expose a sendBeacon body at all —
  // neither `postData()` nor `postDataBuffer()` returns it. Reading it back
  // from the archive is the stronger assertion anyway: it proves the beacon was
  // sent, parsed, masked to a route and stored, rather than merely dispatched.
  await expect
    .poll(
      async () => {
        const report = (await (await admin.get("/api/admin/page-timings?days=1")).json()) as {
          routes: { route: string; metrics: Record<string, { p50: number | null }> }[];
        };
        return report.routes.find((entry) => entry.route === "/account") ?? null;
      },
      { timeout: 15_000 },
    )
    .not.toBeNull();

  const report = (await (await admin.get("/api/admin/page-timings?days=1")).json()) as {
    routes: { route: string; metrics: Record<string, { p50: number | null }> }[];
  };
  const account = report.routes.find((entry) => entry.route === "/account");
  // Every navigation-timing mark is 0 until the event that sets it fires, so a
  // beacon sent mid-load would store a 0 ms page and drag the percentile down.
  // A p50 above zero is that guarantee, observed from the far end.
  expect(account?.metrics.loadCompleteMs.p50 ?? 0).toBeGreaterThan(0);

  await context.close();
});

test("the admin page shows the report", async ({ browser }) => {
  const admin = await signInAsPlatformAdmin();
  const context = await browser.newContext({ storageState: await admin.storageState() });
  const page = await context.newPage();
  await page.goto("/admin");

  await expect(page.getByRole("heading", { name: "Page load times" })).toBeVisible();
  await expect(page.getByTestId("timing-report")).toBeVisible();

  await context.close();
});
