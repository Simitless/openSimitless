import { expect, request as pwRequest, test } from "@playwright/test";
import { API_BASE, signUp } from "./helpers";

/**
 * Passkeys (WebAuthn), through a virtual authenticator.
 *
 * Chromium's `WebAuthn.addVirtualAuthenticator` is a real implementation of
 * the authenticator side of the ceremony, not a stub of our code: the browser
 * still checks the relying-party id, still refuses a credential made for
 * another origin, and still produces a signed assertion the server verifies
 * with `@simplewebauthn/server`. That is the whole reason to test it this way
 * — a mocked `navigator.credentials` would prove our buttons call something,
 * and prove nothing about whether the key we stored can ever sign in.
 *
 * `hasResidentKey` is what makes the credential *discoverable*: the sign-in
 * button asks for no email, so the authenticator has to volunteer which
 * accounts it holds for this site. Without it the ceremony would find nothing
 * and the test would fail for a reason that has nothing to do with the code.
 */

const ORIGIN = { Origin: "http://localhost:5173" };

test("enrol a passkey on the account page, then sign in with it", async ({ browser }) => {
  const { api } = await signUp();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();

  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });

  await page.goto("/account");
  await expect(page.getByTestId("passkeys-section")).toBeVisible();
  await expect(page.getByTestId("passkey-none")).toBeVisible();

  await page.getByTestId("passkey-name").fill("Work laptop");
  await page.getByTestId("passkey-add").click();
  await expect(page.getByTestId("passkey-list")).toContainText("Work laptop");
  // One passkey is one device away from a lockout, and the account page says
  // so while somebody is looking at their list of one.
  await expect(page.getByTestId("passkey-only-one")).toBeVisible();

  // The credential really is in the authenticator, not just in our table.
  const stored = await cdp.send("WebAuthn.getCredentials", { authenticatorId });
  expect(stored.credentials.length).toBe(1);
  expect(stored.credentials[0].isResidentCredential).toBe(true);

  // Sign out, and back in with nothing but the authenticator — no address
  // typed, no password. This is the assertion the whole feature exists for.
  await page.getByRole("button", { name: /sign out/i }).click();
  await expect(page.getByTestId("passkey-signin")).toBeVisible();
  await page.getByTestId("passkey-signin").click();
  await expect(page.getByRole("button", { name: /sign out/i })).toBeVisible();

  // And removing it leaves the account with none, which is the state the
  // section started in — a passkey is not a one-way door.
  await page.goto("/account");
  await expect(page.getByTestId("passkey-list")).toContainText("Work laptop");
  await page
    .getByRole("button", { name: /^remove$/i })
    .first()
    .click();
  await expect(page.getByTestId("passkey-none")).toBeVisible();

  await cdp.send("WebAuthn.removeVirtualAuthenticator", { authenticatorId });
  await context.close();
});

test("a passkey belongs to one account: another signed-in user cannot delete it", async ({
  browser,
}) => {
  const owner = await signUp();
  const context = await browser.newContext({ storageState: await owner.api.storageState() });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });

  await page.goto("/account");
  await page.getByTestId("passkey-name").fill("Owner key");
  await page.getByTestId("passkey-add").click();
  await expect(page.getByTestId("passkey-list")).toContainText("Owner key");

  const listed = await owner.api.get("/api/auth/passkey/list-user-passkeys");
  expect(listed.ok(), await listed.text()).toBeTruthy();
  const rows = (await listed.json()) as { id: string; name: string | null }[];
  expect(rows.length).toBe(1);

  // A second account, naming the first one's passkey id directly. The id is
  // not a secret — it is rendered in a data-testid on the owner's own screen —
  // so the refusal has to come from the session, not from the id being hard
  // to guess.
  const stranger = await signUp();
  const deleted = await stranger.api.post("/api/auth/passkey/delete-passkey", {
    data: { id: rows[0].id },
    headers: ORIGIN,
  });
  expect(deleted.status(), "a stranger deleted somebody else's passkey").not.toBe(200);

  const after = (await (await owner.api.get("/api/auth/passkey/list-user-passkeys")).json()) as {
    id: string;
  }[];
  expect(after.length, "the passkey did not survive a stranger's delete").toBe(1);

  await context.close();
});

test("a deployment that can host passkeys says so, unauthenticated", async () => {
  const anon = await pwRequest.newContext({ baseURL: API_BASE, extraHTTPHeaders: ORIGIN });
  const meta = await anon.get("/api/meta/auth");
  expect(meta.ok()).toBeTruthy();
  // The sign-in page needs this before anyone is signed in, and it is a
  // deployment-wide capability rather than anything per-account — the same
  // reason `sso` and `samlSso` are public here.
  expect((await meta.json()) as { passkeys: boolean }).toMatchObject({ passkeys: true });
  await anon.dispose();
});
