import { expect, request as pwRequest, test } from "@playwright/test";
import { API_BASE, signUp } from "./helpers";

/**
 * B58 — the browsers an account has signed in from.
 *
 * What is observable here is the *recording*: that a browser is remembered,
 * that the same one signing in again is the same one, and that a different
 * one is not. The decision to email is `signInDecision`'s and is unit-tested
 * — there is no mail catcher in this suite, and asserting "an email was sent"
 * against a stub would prove the call site and nothing about the rule.
 */

const ORIGIN = { Origin: "http://localhost:5173" };

interface Device {
  id: string;
  label: string;
  network: string | null;
  lastSeenAt: string;
}

test("the same browser is remembered; a different one is a second device", async () => {
  const { api, email, password } = await signUp();

  const first = (await (await api.get("/api/me/devices")).json()) as Device[];
  expect(first.length, "signing up should record the browser it happened in").toBe(1);
  expect(first[0].label).toBeTruthy();

  // The same context signs in again. It still carries the device cookie, so
  // this is the SAME browser and must not become a second row — that is the
  // whole point of identifying a device by a cookie rather than by a
  // user-agent string, which every browser on earth shares with thousands.
  const again = await api.post("/api/auth/sign-in/email", {
    data: { email, password },
    headers: ORIGIN,
  });
  expect(again.ok(), await again.text()).toBeTruthy();
  const still = (await (await api.get("/api/me/devices")).json()) as Device[];
  expect(still.length, "the same browser was counted twice").toBe(1);
  expect(new Date(still[0].lastSeenAt).getTime()).toBeGreaterThanOrEqual(
    new Date(first[0].lastSeenAt).getTime(),
  );

  // A fresh context is a browser that has never been here: no device cookie,
  // so a stranger, so a second row — and the account owner gets the email
  // that this whole feature exists to send.
  const elsewhere = await pwRequest.newContext({ baseURL: API_BASE, extraHTTPHeaders: ORIGIN });
  const signedIn = await elsewhere.post("/api/auth/sign-in/email", {
    data: { email, password },
  });
  expect(signedIn.ok(), await signedIn.text()).toBeTruthy();
  const both = (await (await api.get("/api/me/devices")).json()) as Device[];
  expect(both.length, "a browser we had never seen was not recorded").toBe(2);
  await elsewhere.dispose();
});

test("forgetting a device removes it, and only its owner may", async () => {
  const { api } = await signUp();
  const devices = (await (await api.get("/api/me/devices")).json()) as Device[];
  expect(devices.length).toBe(1);

  // A second account cannot reach into the first one's list. The id is not a
  // secret — it is rendered on the owner's own account page — so the refusal
  // has to come from the session and not from the id being hard to guess.
  const stranger = await signUp();
  const refused = await stranger.api.delete(`/api/me/devices/${devices[0].id}`);
  expect(refused.status(), "a stranger forgot somebody else's device").toBe(404);
  expect(((await (await api.get("/api/me/devices")).json()) as Device[]).length).toBe(1);

  const forgotten = await api.delete(`/api/me/devices/${devices[0].id}`);
  expect(forgotten.ok(), await forgotten.text()).toBeTruthy();
  expect(((await (await api.get("/api/me/devices")).json()) as Device[]).length).toBe(0);
});

test("the account page lists the devices and can forget one", async ({ browser }) => {
  const { api } = await signUp();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto("/account");

  await expect(page.getByTestId("devices-section")).toBeVisible();
  const list = page.getByTestId("device-list");
  await expect(list.getByRole("listitem")).toHaveCount(1);

  await page
    .getByRole("button", { name: /^forget$/i })
    .first()
    .click();
  await expect(page.getByTestId("device-none")).toBeVisible();
  await context.close();
});
