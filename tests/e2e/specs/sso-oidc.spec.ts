import { expect, type Page, test } from "./fixtures";
import { API_BASE } from "./helpers";

/**
 * B6 — maker sign-in through the deployment's own IdP (self-host SSO).
 *
 * The IdP is `oidc-idp.mjs` (see its header for what it does and does not
 * prove): a real authorization-code exchange with a real RS256 id_token,
 * where the IdP already has a session — so clicking the button lands the
 * browser straight back, signed in. That instant round-trip IS the
 * enterprise experience being bought.
 */

async function signInWithSso(page: Page): Promise<{ id: string; email: string }> {
  await page.goto("/");
  // The button's label is the deployment's own name for its IdP.
  const button = page.getByTestId("sso-button");
  await expect(button).toHaveText(/Acme SSO/);
  await button.click();
  // IdP redirects straight back; the session lands and the app shell renders.
  await expect(page.getByText(/workspace/i).first()).toBeVisible({ timeout: 15_000 });
  const session = await page.evaluate(async () => {
    const response = await fetch("/api/auth/get-session");
    return (await response.json()) as { user?: { id: string; email: string } };
  });
  expect(session.user, "the round-trip should have produced a session").toBeTruthy();
  return session.user as { id: string; email: string };
}

test("the deployment advertises its IdP, unauthenticated", async ({ request }) => {
  const response = await request.get(`${API_BASE}/api/meta/auth`);
  expect(response.ok(), await response.text()).toBeTruthy();
  // Exact, not partial: the sign-in page draws whatever is here, so a field
  // appearing unannounced is a button appearing unannounced. B6 P3 added
  // `samlSso` beside it — two fields rather than one, because the buttons
  // they draw are not the same gesture (OIDC goes through the client's
  // `signIn.social`; SAML is a plain link, since the browser must leave with
  // a GET). `saml-signin.spec.ts` asserts the SAML half. B56 added `passkeys`,
  // which is a capability rather than a provider: whether this deployment
  // mounted the WebAuthn routes at all, which the browser cannot infer from
  // its own support. B130 added `platformUrl`, which draws no button: it is
  // the platform's own address, for the page a session made on a customer's
  // domain shows in place of the account (the same bundle is served there,
  // and has no other way to know where the account is managed). Updating
  // this list is the announcement.
  expect(await response.json()).toEqual({
    sso: { name: "Acme SSO" },
    samlSso: { name: "Acme SAML" },
    passkeys: true,
    platformUrl: "http://localhost:5173",
  });
});

test("the SSO button signs a maker in through the IdP, and again onto the SAME account", async ({
  browser,
}) => {
  const first = await browser.newContext();
  const user = await signInWithSso(await first.newPage());
  expect(user.email).toBe("idp-user@example.test");
  await first.close();

  // A fresh browser, same directory user: the second sign-in must land on
  // the account the first one created — the IdP being the authority on who
  // someone is is the feature, and a duplicate account would break it.
  const second = await browser.newContext();
  const again = await signInWithSso(await second.newPage());
  expect(again.id, "the directory user maps to ONE account").toBe(user.id);
  await second.close();
});
