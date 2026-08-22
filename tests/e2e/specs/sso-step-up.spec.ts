import { expect, type Page, request as pwRequest, test } from "@playwright/test";
import { API_BASE, createApp, createWorkspace } from "./helpers";

/**
 * B61 — step-up for an account that has no password and no second factor.
 *
 * B57 shipped with this stated as a gap: an account that only ever arrives
 * through an identity provider had nothing to prove itself with, so the gate
 * stood down for it. Closing it means asking the IdP to re-authenticate the
 * person — and the whole difficulty is that an ordinary SSO round trip proves
 * nothing, because the IdP already has a session and bounces straight back.
 *
 * So the assertions that matter are not "it worked". They are: that the
 * platform ASKS for a re-authentication (`prompt=login` and `max_age=0`), and
 * that it REFUSES an answer whose `auth_time` says nobody was actually asked.
 * `oidc-idp.mjs` can be told to claim a stale authentication for exactly that.
 */

const IDP = "http://localhost:5556";

async function idpControl() {
  return pwRequest.newContext({ baseURL: IDP });
}

/** Sign in through the IdP and come back with a browser page that holds it. */
async function ssoSignIn(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByTestId("sso-button").click();
  await expect(page.getByRole("button", { name: /sign out/i })).toBeVisible({ timeout: 15_000 });
}

test("an SSO-only account is offered its identity provider, and nothing else", async ({
  browser,
}) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await ssoSignIn(page);

  const status = await page.evaluate(async () => {
    const response = await fetch("/api/me/step-up");
    return (await response.json()) as { required: boolean; fresh: boolean; methods: string[] };
  });
  // No password, no TOTP. Before B61 this list was empty and the gate stood
  // down — an SSO account could export in bulk with no proof at all.
  expect(status.methods).toEqual(["sso"]);
  expect(status.required).toBe(true);
  expect(status.fresh).toBe(false);
  await context.close();
});

test("the round trip asks the IdP to re-authenticate, and then counts as a proof", async ({
  browser,
}) => {
  const control = await idpControl();
  await control.post("/__stale", { data: { seconds: 0 } });

  const context = await browser.newContext();
  const page = await context.newPage();
  await ssoSignIn(page);

  // A workspace to export from, so the gate has something to guard.
  const api = context.request;
  const workspace = await createWorkspace(api);
  const app = await createApp(api, workspace.id);
  const exportUrl = `/api/workspaces/${workspace.id}/applications/${app.id}/export.zip`;

  const refused = await api.get(exportUrl);
  expect(refused.status(), "an SSO account exported with no proof").toBe(403);
  expect(((await refused.json()) as { stepUp: { methods: string[] } }).stepUp.methods).toEqual([
    "sso",
  ]);

  // The round trip. The browser leaves for the IdP and comes back to the path
  // it was sent from — which is what makes this usable in front of a download.
  await page.goto("/api/me/step-up/sso/start?returnTo=/account");
  await expect(page).toHaveURL(/\/account$/, { timeout: 15_000 });

  // What the platform actually asked the IdP for. Without both of these the
  // round trip is decorative: `prompt=login` requests a re-authentication and
  // `max_age=0` is what makes `auth_time` a required, checkable claim.
  const asked = (await (await control.get("/__last")).json()) as {
    prompt: string | null;
    max_age: string | null;
  };
  expect(asked.prompt).toBe("login");
  expect(asked.max_age).toBe("0");

  const after = (await (await api.get("/api/me/step-up")).json()) as { fresh: boolean };
  expect(after.fresh, "a completed re-authentication did not count").toBe(true);
  expect((await api.get(exportUrl)).ok(), "the export was still refused after a proof").toBe(true);

  await control.dispose();
  await context.close();
});

test("an IdP that did not really re-authenticate is refused", async ({ browser }) => {
  const control = await idpControl();
  // The IdP answers with an `auth_time` an hour old: it reused its own
  // session instead of asking anybody anything. That is precisely the case
  // `prompt=login` alone cannot detect, and the reason `max_age=0` is sent.
  await control.post("/__stale", { data: { seconds: 3600 } });

  const context = await browser.newContext();
  const page = await context.newPage();
  await ssoSignIn(page);

  const response = await page.goto("/api/me/step-up/sso/start?returnTo=/account");
  expect(response?.status(), "a stale authentication was accepted as a proof").toBe(403);
  expect(await page.textContent("body")).toContain("fresh sign-in");

  const status = (await (await context.request.get("/api/me/step-up")).json()) as {
    fresh: boolean;
  };
  expect(status.fresh, "a refused round trip still recorded a proof").toBe(false);

  await control.post("/__stale", { data: { seconds: 0 } });
  await control.dispose();
  await context.close();
});

test("a state minted for one session cannot be spent by another", async ({ browser }) => {
  const control = await idpControl();
  await control.post("/__stale", { data: { seconds: 0 } });

  const context = await browser.newContext();
  const page = await context.newPage();
  await ssoSignIn(page);

  // Take the state out of the authorization redirect without following it.
  const start = await context.request.get(
    `${API_BASE}/api/me/step-up/sso/start?returnTo=/account`,
    {
      maxRedirects: 0,
    },
  );
  const location = start.headers().location ?? "";
  const state = new URL(location).searchParams.get("state") ?? "";
  expect(state, "no state in the authorization redirect").toBeTruthy();

  // A different signed-in browser tries to complete it. The state is signed,
  // so it cannot be forged — but it is also BOUND to the session that asked
  // for it, which is what stops a stolen redirect from proving anything about
  // somebody else's session.
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await ssoSignIn(otherPage);
  const stolen = await other.request.get(
    `${API_BASE}/api/me/step-up/sso/callback?code=whatever&state=${encodeURIComponent(state)}`,
  );
  expect(stolen.status(), "a state was spent by a session it was not minted for").toBe(403);

  await control.dispose();
  await other.close();
  await context.close();
});
