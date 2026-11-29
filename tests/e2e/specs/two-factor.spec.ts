import { createHmac } from "node:crypto";
import { expect, request as pwRequest, test } from "./fixtures";
import { API_BASE, signUp } from "./helpers";

/**
 * Two-factor authentication: TOTP with recovery codes.
 *
 * The point of the tests is not that Better Auth can do TOTP — it can — but
 * that the three states this app puts around it hold: an enrolment that is
 * not confirmed arms nothing, a confirmed one puts a challenge in front of a
 * correct password, and a recovery code spends itself.
 *
 * The codes are computed here rather than mocked, because a TOTP that is
 * only ever checked against a stub proves the wiring and not the clock: the
 * period, the digit count and the base32 the server hands out all have to
 * agree with a real authenticator, and this is the only place that is
 * checked end to end.
 */

const ORIGIN = { Origin: "http://localhost:5173" };
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Decode(input: string): Buffer {
  const clean = input.replace(/=+$/, "").toUpperCase();
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of clean) {
    const index = B32.indexOf(char);
    if (index < 0) continue;
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((value >> bits) & 0xff);
    }
  }
  return Buffer.from(out);
}

/** RFC 6238, with the period and digit count this deployment configures. */
function totp(secret: string, at = Date.now()): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 1000 / 30)));
  const digest = createHmac("sha1", base32Decode(secret)).update(counter).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 1_000_000).padStart(6, "0");
}

function secretOf(uri: string): string {
  const secret = new URL(uri).searchParams.get("secret");
  expect(secret, `no secret in ${uri}`).toBeTruthy();
  return secret as string;
}

test("enrol in the browser, then the next sign-in is challenged", async ({ browser }) => {
  const { api, email, password } = await signUp();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto("/account");

  const section = page.getByTestId("two-factor-section");
  await expect(section).toBeVisible();
  await section.getByPlaceholder(/current password/i).fill(password);
  await page.getByTestId("two-factor-enable").click();

  // Enrolment hands back the URI and the recovery codes at the same moment,
  // and this is the only moment: the codes are hashed on issue.
  // `textContent` rather than `innerText`: the codes are newline-joined in
  // the DOM, and only the raw text node is guaranteed to keep them.
  const uri = (await page.getByTestId("two-factor-uri").textContent()) ?? "";
  const codes = ((await page.getByTestId("two-factor-codes").textContent()) ?? "").split("\n");
  expect(codes.length).toBe(10);
  const secret = secretOf(uri);

  // Before confirming, the enrolment is a row nobody is challenged against:
  // a sign-in in a fresh context still lands in the shell.
  const early = await pwRequest.newContext({ baseURL: API_BASE, extraHTTPHeaders: ORIGIN });
  const earlyIn = await early.post("/api/auth/sign-in/email", { data: { email, password } });
  expect(((await earlyIn.json()) as { twoFactorRedirect?: boolean }).twoFactorRedirect).toBeFalsy();
  await early.dispose();

  await page.getByTestId("two-factor-code").fill(totp(secret));
  await page.getByTestId("two-factor-arm").click();
  await expect(page.getByTestId("two-factor-status")).toBeVisible();

  // A fresh browser, the right password — and a challenge instead of the app.
  const second = await browser.newContext();
  const signIn = await second.newPage();
  await signIn.goto("/");
  await signIn.getByPlaceholder(/email/i).fill(email);
  await signIn.getByPlaceholder(/password/i).fill(password);
  await signIn.getByRole("button", { name: /^sign in$/i }).click();
  await expect(signIn.getByTestId("signin-otp")).toBeVisible();
  await expect(signIn.getByRole("button", { name: /sign out/i })).toHaveCount(0);

  // The challenge has to survive its own arrival: the sign-in that opens it
  // also makes the session store refetch, which used to blank the tree and
  // remount this form (until B141; the next test is about that). It once
  // came back as an empty password form with the half-finished sign-in
  // stranded server-side.
  await signIn.reload();
  await expect(signIn.getByPlaceholder(/email/i)).toBeVisible();

  await signIn.getByPlaceholder(/email/i).fill(email);
  await signIn.getByPlaceholder(/password/i).fill(password);
  await signIn.getByRole("button", { name: /^sign in$/i }).click();
  await expect(signIn.getByTestId("signin-otp")).toBeVisible();

  // And a way back out, for the wrong account or the missing phone.
  await signIn.getByTestId("signin-otp-cancel").click();
  await expect(signIn.getByPlaceholder(/password/i)).toBeVisible();
  await signIn.getByPlaceholder(/email/i).fill(email);
  await signIn.getByPlaceholder(/password/i).fill(password);
  await signIn.getByRole("button", { name: /^sign in$/i }).click();

  await signIn.getByTestId("signin-otp").fill(totp(secret));
  await signIn.getByTestId("signin-otp-submit").click();
  await expect(signIn.getByRole("button", { name: /sign out/i })).toBeVisible();

  await second.close();
  await context.close();
});

/**
 * B141 — the challenge that first appears is the one that stays.
 *
 * The sign-in that opens the challenge also makes the auth client re-read
 * the session, about ten milliseconds later. The app used to blank the page
 * for that re-read, so the challenge was drawn, torn down and drawn again,
 * and a code typed into the first one went into a field that was then
 * replaced by an empty one: "Verify" did nothing, and said nothing. The
 * test above typed the moment the field appeared, and lost that race about
 * one run in a few hundred. Here it is lost on purpose, every time: the
 * code goes in during the very frame the field first exists.
 */
test("a code typed the moment the challenge appears is still there, and verifies", async ({
  browser,
}) => {
  const { api, email, password } = await signUp();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto("/account");
  const section = page.getByTestId("two-factor-section");
  await section.getByPlaceholder(/current password/i).fill(password);
  await page.getByTestId("two-factor-enable").click();
  const secret = secretOf((await page.getByTestId("two-factor-uri").textContent()) ?? "");
  await page.getByTestId("two-factor-code").fill(totp(secret));
  await page.getByTestId("two-factor-arm").click();
  await expect(page.getByTestId("two-factor-status")).toBeVisible();

  const second = await browser.newContext();
  const signIn = await second.newPage();
  // Type as a keystroke reaches React — the native setter, then an input
  // event — from inside the page, in the frame the field is first there.
  await signIn.addInitScript((code) => {
    const seen = window as unknown as { firstField?: HTMLInputElement };
    new MutationObserver(() => {
      const field = document.querySelector<HTMLInputElement>('[data-testid="signin-otp"]');
      if (!field || seen.firstField) return;
      seen.firstField = field;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(field, code);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    }).observe(document, { childList: true, subtree: true });
  }, totp(secret));
  await signIn.goto("/");
  await signIn.getByPlaceholder(/email/i).fill(email);
  await signIn.getByPlaceholder(/password/i).fill(password);
  const reread = signIn.waitForResponse((response) =>
    response.url().includes("/api/auth/get-session"),
  );
  await signIn.getByRole("button", { name: /^sign in$/i }).click();
  await reread;

  const field = signIn.getByTestId("signin-otp");
  await expect(field).toBeVisible();
  // The same field, with the code still in it.
  expect(
    await field.evaluate(
      (now) => now === (window as unknown as { firstField?: HTMLInputElement }).firstField,
    ),
    "the challenge was torn down and drawn again",
  ).toBe(true);
  await expect(field).toHaveValue(/^\d{6}$/);
  // And it is enough to finish with: nothing has to be typed twice.
  await signIn.getByTestId("signin-otp-submit").click();
  await expect(signIn.getByRole("button", { name: /sign out/i })).toBeVisible();

  await second.close();
  await context.close();
});

test("a recovery code signs in once, and a wrong code never does", async () => {
  const { api, email, password } = await signUp();

  const enabled = await api.post("/api/auth/two-factor/enable", {
    data: { password },
    headers: ORIGIN,
  });
  expect(enabled.ok(), await enabled.text()).toBeTruthy();
  const enrolment = (await enabled.json()) as { totpURI: string; backupCodes: string[] };
  const secret = secretOf(enrolment.totpURI);
  const armed = await api.post("/api/auth/two-factor/verify-totp", {
    data: { code: totp(secret) },
    headers: ORIGIN,
  });
  expect(armed.ok(), await armed.text()).toBeTruthy();

  const spend = async (code: string, kind: "verify-totp" | "verify-backup-code") => {
    const device = await pwRequest.newContext({ baseURL: API_BASE, extraHTTPHeaders: ORIGIN });
    const start = await device.post("/api/auth/sign-in/email", { data: { email, password } });
    expect(((await start.json()) as { twoFactorRedirect?: boolean }).twoFactorRedirect).toBe(true);
    // The half-signed-in state is exactly that: no session until the second
    // factor lands, so a stalled challenge is not a way in.
    expect(await (await device.get("/api/auth/get-session")).json()).toBeNull();
    const verified = await device.post(`/api/auth/two-factor/${kind}`, {
      data: { code },
      headers: ORIGIN,
    });
    const session = verified.ok() ? await (await device.get("/api/auth/get-session")).json() : null;
    await device.dispose();
    return { status: verified.status(), signedIn: session !== null };
  };

  const [first] = enrolment.backupCodes;
  expect((await spend(first, "verify-backup-code")).signedIn).toBe(true);
  // Spent once and gone: a recovery code left lying around in a password
  // manager is not a permanent second key to the account.
  expect((await spend(first, "verify-backup-code")).signedIn).toBe(false);
  expect((await spend("000000", "verify-totp")).signedIn).toBe(false);
  expect((await spend(enrolment.backupCodes[1], "verify-backup-code")).signedIn).toBe(true);

  // Turning it off returns the account to one factor.
  const off = await api.post("/api/auth/two-factor/disable", {
    data: { password },
    headers: ORIGIN,
  });
  expect(off.ok(), await off.text()).toBeTruthy();
  const plain = await pwRequest.newContext({ baseURL: API_BASE, extraHTTPHeaders: ORIGIN });
  const back = await plain.post("/api/auth/sign-in/email", { data: { email, password } });
  expect(((await back.json()) as { twoFactorRedirect?: boolean }).twoFactorRedirect).toBeFalsy();
  await plain.dispose();
});
