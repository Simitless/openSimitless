import { expect, test } from "@playwright/test";

/**
 * B6 P3 — signing in through a SAML 2.0 IdP.
 *
 * This is the spec B6 P2 said the feature was waiting for. Everything here
 * turns bytes an unauthenticated caller posted into a session, so what it has
 * to prove is not "the happy path draws a button" but the three things whose
 * absence would be an authentication bypass:
 *
 *   1. a correctly signed assertion produces a real session,
 *   2. a tampered one does not, and
 *   3. a *correctly signed* one cannot be used twice.
 *
 * (3) is the one a signature does nothing about, and the reason
 * `saml-idp.mjs` has a `/replay` endpoint that re-posts the previous
 * Response byte for byte.
 *
 * The IdP is real to the extent that matters: it mints an RSA key at startup
 * and signs with it, so the platform is doing genuine XML-DSIG verification
 * against a certificate it was configured with, not an inspection.
 */

const IDP = "http://localhost:5557";

test("the sign-in page offers the deployment's SAML IdP by its own name", async ({ page }) => {
  await page.goto("/");
  const button = page.getByTestId("saml-sso-button");
  await expect(button).toBeVisible();
  // The label is the deployment's, from SAML_NAME — an admin who called it
  // "Acme SAML" should see "Acme SAML" and not the word SAML.
  await expect(button).toContainText("Acme SAML");
  // It is a link, not a button: the browser has to LEAVE with a GET so the
  // IdP can redirect it onward, which `fetch` cannot do.
  await expect(button).toHaveAttribute("href", "/api/auth/saml/login");
});

test("a signed assertion signs the person in, and the account is theirs on the way back", async ({
  page,
}) => {
  // The IdP auto-posts its signed Response at the ACS, exactly as a real one
  // does once its own session exists. Following it from a blank context is
  // the whole flow: no password, no account beforehand.
  await page.goto(`${IDP}/sso`);
  await page.waitForURL("**/", { timeout: 20_000 });

  // Signed in: the workspaces screen is behind auth, and the sign-in form is
  // gone. Asserting both, because either alone can be true for a bad reason.
  await expect(page.getByTestId("saml-sso-button")).toHaveCount(0);
  const session = await page.request.get("/api/auth/get-session");
  expect(session.ok(), await session.text()).toBeTruthy();
  const body = (await session.json()) as { user?: { email?: string; emailVerified?: boolean } };
  expect(body.user?.email).toBe("saml-user@example.test");
  // The directory has just proved the address; making them hunt for a
  // confirmation mail afterwards would be the wrong answer, and is the same
  // claim `trustedProviders` makes for OIDC.
  expect(body.user?.emailVerified).toBe(true);
});

test("the same signed assertion cannot be spent twice", async ({ browser }) => {
  // First use in one context, to mint and consume an assertion…
  const first = await browser.newContext();
  const firstPage = await first.newPage();
  await firstPage.goto(`${IDP}/sso`);
  await firstPage.waitForURL("**/", { timeout: 20_000 });
  const ok = await firstPage.request.get("/api/auth/get-session");
  expect(((await ok.json()) as { user?: unknown }).user, "the first use works").toBeTruthy();
  await first.close();

  // …then the SAME bytes again, from a context that has never signed in.
  // `/replay` re-posts the previous Response verbatim rather than minting a
  // new one, so the signature is still perfectly valid — which is exactly
  // the point. Only the spent-id check stands between this and a session.
  const second = await browser.newContext();
  const secondPage = await second.newPage();
  await secondPage.goto(`${IDP}/replay`);
  await secondPage.waitForURL(/sso=failed/, { timeout: 20_000 });
  const refused = await secondPage.request.get("/api/auth/get-session");
  const refusedBody = (await refused.json()) as { user?: unknown } | null;
  expect(refusedBody?.user ?? null, "a replayed assertion must not sign anybody in").toBeNull();
  await second.close();
});

test("an assertion whose contents were edited after signing is refused", async ({ request }) => {
  // Take a genuine signed Response and change one thing inside it — the
  // address, which is what the account is keyed on. The signature no longer
  // covers the document, and that must be the end of it.
  const html = await (await request.get(`${IDP}/sso`)).text();
  const original = html.match(/name="SAMLResponse" value="([^"]+)"/)?.[1];
  expect(original, "the IdP fixture returned no assertion").toBeTruthy();
  const xml = Buffer.from(original ?? "", "base64").toString("utf8");
  expect(xml, "sanity: the address is in there to be tampered with").toContain(
    "saml-user@example.test",
  );
  const tampered = Buffer.from(
    xml.replace("saml-user@example.test", "attacker@example.test"),
  ).toString("base64");

  const response = await request.post("/api/auth/saml/acs", {
    form: { SAMLResponse: tampered },
    maxRedirects: 0,
  });
  // Refused the same way every refusal is refused — the differences between
  // "bad signature", "wrong audience" and "already used" are an oracle for an
  // unauthenticated caller, so they are all one redirect.
  expect(response.status()).toBe(302);
  expect(response.headers().location).toContain("sso=failed");
  // And no account was created for the address the attacker asked for.
  const session = await request.get("/api/auth/get-session");
  const body = (await session.json()) as { user?: { email?: string } } | null;
  expect(body?.user?.email ?? null).not.toBe("attacker@example.test");
});

test("the SP publishes metadata an IdP administrator can import", async ({ request }) => {
  const response = await request.get("/api/auth/saml/metadata");
  expect(response.ok(), await response.text()).toBeTruthy();
  const xml = await response.text();
  // The two things the administrator on the other side needs, and the reason
  // this endpoint is public: it is consumed by somebody who by definition
  // cannot yet sign in.
  expect(xml).toContain("EntityDescriptor");
  expect(xml).toContain("http://localhost:3001/api/auth/saml/acs");
});
