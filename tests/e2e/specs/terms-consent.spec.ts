import { expect, request as pwRequest, test } from "./fixtures";
import { API_BASE } from "./helpers";

/**
 * B33 — SaaS consent & terms acceptance.
 *
 * Three surfaces: the signup form's required checkbox (and the acceptance
 * row it records), the re-acceptance banner for a signed-in account whose
 * consent doesn't cover the current TERMS_VERSION, and the built-in
 * /terms + /privacy pages every consent link falls back to.
 */

const ORIGIN = { Origin: "http://localhost:5173" };

test("signup requires the terms checkbox and records the acceptance", async ({ page }) => {
  const stamp = Date.now();
  const email = `terms-ui-${stamp}@example.com`;

  await page.goto("/");
  await page.getByRole("button", { name: /create one/i }).click();
  await page.getByPlaceholder(/name/i).first().fill("Terms UI User");
  await page.getByPlaceholder(/email/i).fill(email);
  await page.getByPlaceholder(/password/i).fill("a-strong-password-1");

  // The checkbox gates the submit button, and links to both documents.
  await expect(page.getByRole("button", { name: /create account/i })).toBeDisabled();
  await expect(page.getByRole("link", { name: /terms of service/i })).toBeVisible();
  await expect(page.getByRole("link", { name: /privacy policy/i })).toBeVisible();
  await page.getByTestId("terms-checkbox").check();
  await page.getByRole("button", { name: /create account/i }).click();
  await expect(page.getByText(/welcome to simitless/i)).toBeVisible();

  // The durable evidence: an acceptance row for the current version — so
  // the signed-in shell shows no re-acceptance banner.
  const me = await page.request.get("/api/me/terms");
  expect(me.ok()).toBeTruthy();
  const status = (await me.json()) as { accepted: boolean; required: boolean };
  expect(status.required).toBe(true);
  expect(status.accepted).toBe(true);
  await expect(page.getByTestId("terms-banner")).toHaveCount(0);
});

test("an account without consent sees the banner; Accept records and clears it", async ({
  page,
}) => {
  // API-created account, deliberately skipping the acceptance the signup
  // form would have recorded — the state of an account predating consent
  // tracking, or one signed up before a TERMS_VERSION bump.
  const stamp = Date.now();
  const email = `terms-banner-${stamp}@example.com`;
  const password = "a-strong-password-1";
  const api = await pwRequest.newContext({ baseURL: API_BASE, extraHTTPHeaders: ORIGIN });
  const created = await api.post("/api/auth/sign-up/email", {
    data: { email, password, name: "Terms Banner User" },
  });
  expect(created.ok()).toBeTruthy();

  // Accepting an *old* version is recorded but does not satisfy the
  // current one.
  const stale = await api.post("/api/me/terms/accept", { data: { version: "0" } });
  expect(stale.status()).toBe(201);
  expect(((await stale.json()) as { accepted: boolean }).accepted).toBe(false);
  const before = (await (await api.get("/api/me/terms")).json()) as { accepted: boolean };
  expect(before.accepted).toBe(false);

  // In the browser: sign in → banner is up → Accept → banner gone.
  await page.goto("/");
  await page.getByPlaceholder(/email/i).fill(email);
  await page.getByPlaceholder(/password/i).fill(password);
  await page.getByRole("button", { name: /^sign in$/i }).click();
  await expect(page.getByTestId("terms-banner")).toBeVisible();
  await page
    .getByTestId("terms-banner")
    .getByRole("button", { name: /accept/i })
    .click();
  await expect(page.getByTestId("terms-banner")).toHaveCount(0);

  const after = (await (await api.get("/api/me/terms")).json()) as { accepted: boolean };
  expect(after.accepted).toBe(true);
  await api.dispose();
});

test("anonymous guests are never prompted", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /just try it/i }).click();
  // The guest lands in the shell (header with sign out) with no banner.
  await expect(page.getByRole("button", { name: /sign out/i })).toBeVisible();
  await expect(page.getByTestId("terms-banner")).toHaveCount(0);
});

test("built-in /terms and /privacy pages render without a session", async ({ browser }) => {
  const context = await browser.newContext(); // no cookies — a true visitor
  const page = await context.newPage();

  await page.goto("/terms");
  await expect(page.getByRole("heading", { name: /terms of service/i })).toBeVisible();
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { name: /privacy policy/i })).toBeVisible();
  // The open build counts nothing, so it has no counting to disclose: the
  // paragraph is the hosted build's (commercial.ts, CommercialVisitCounting).
  await expect(page.getByText(/Any additional analytics an operator adds/)).toBeVisible();
  await expect(page.getByTestId("visit-counting")).toHaveCount(0);

  // And the public metadata the signup form builds its links from.
  const meta = await page.request.get("/api/meta/terms");
  expect(meta.ok()).toBeTruthy();
  const body = (await meta.json()) as { version: string };
  expect(body.version.length).toBeGreaterThan(0);
  await context.close();
});

/**
 * The banner's question and the signup's answer race, and the answer used to
 * lose silently.
 *
 * `signUp.email` establishes the session, so the signed-in shell mounts
 * `TermsBanner` and it fetches `/api/me/terms` — possibly BEFORE `AuthForm`
 * has posted the acceptance. That answer is a truthful "not accepted",
 * react-query caches it under `["me","terms"]`, and nothing invalidated the
 * key, so the person was asked to accept terms they had ticked a moment
 * earlier and the banner stayed until a reload.
 *
 * The real order is decided by two round trips finishing within a few
 * milliseconds of each other, which is why this surfaced as an occasional e2e
 * failure rather than a bug report. Here the losing order is FORCED — the
 * acceptance is held back until well after the banner has asked — so the test
 * fails deterministically without the invalidation and passes with it.
 */
test("the banner clears even when the acceptance lands after it asked", async ({ page }) => {
  const email = `terms-race-${Date.now()}@example.com`;

  await page.route("**/api/me/terms/accept", async (route) => {
    // Long enough that the banner's own GET has certainly resolved first.
    await new Promise((resolve) => setTimeout(resolve, 2000));
    await route.continue();
  });

  await page.goto("/");
  await page.getByRole("button", { name: /create one/i }).click();
  await page.getByPlaceholder(/name/i).first().fill("Terms Race User");
  await page.getByPlaceholder(/email/i).fill(email);
  await page.getByPlaceholder(/password/i).fill("a-strong-password-1");
  await page.getByTestId("terms-checkbox").check();
  await page.getByRole("button", { name: /create account/i }).click();
  await expect(page.getByText(/welcome to simitless/i)).toBeVisible();

  // The acceptance is real…
  await expect
    .poll(
      async () =>
        ((await (await page.request.get("/api/me/terms")).json()) as { accepted: boolean })
          .accepted,
    )
    .toBe(true);
  // …and the shell agrees, without a reload.
  await expect(page.getByTestId("terms-banner")).toHaveCount(0);
});
