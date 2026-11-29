import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { freshApp } from "./helpers";

/**
 * B141 — re-reading the session does not cost a visitor what they typed.
 *
 * The auth client re-reads the session on its own: when the tab comes back
 * into view, when the browser comes back online, when another tab signs in
 * or out, after each step of a sign-in. For somebody signed out it marks
 * the session "pending" every time, and the app used to blank the whole page
 * while it was — so each re-read tore down the sign-in form and built a new,
 * empty one.
 */

/**
 * The tab coming back into view, as the auth client hears it, and the
 * re-read that follows having been answered.
 */
async function comeBackToTheTab(page: Page): Promise<void> {
  const reread = page.waitForResponse((response) =>
    response.url().includes("/api/auth/get-session"),
  );
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await reread;
  // The answer has to reach the page, and the page has to draw what it makes
  // of it, before there is anything to look at.
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
}

/** Mark the fields as they are now, so "the same field" can be told from "one like it". */
async function markFields(page: Page): Promise<void> {
  await page.evaluate(() => {
    for (const field of document.querySelectorAll("input")) field.dataset.sameField = "yes";
  });
}

test("what is typed on the sign-in page survives the tab coming back into view", async ({
  browser,
}) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/");
  const email = page.getByPlaceholder(/email/i);
  const password = page.getByPlaceholder(/password/i);
  await email.fill("ada@example.test");
  await password.fill("half a passw");
  await markFields(page);

  // Off to the password manager, and back.
  await comeBackToTheTab(page);

  await expect(email).toHaveValue("ada@example.test");
  await expect(password).toHaveValue("half a passw");
  // Not a new form that happens to look the same: the one they were typing in.
  await expect(email).toHaveAttribute("data-same-field", "yes");
  await expect(password).toHaveAttribute("data-same-field", "yes");
  await context.close();
});

test("an error on the sign-in page is still there when the tab comes back", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/");
  await page.getByPlaceholder(/email/i).fill("nobody-here@example.test");
  await page.getByPlaceholder(/password/i).fill("not-a-password-1");
  await page.getByRole("button", { name: /^sign in$/i }).click();
  const refused = page.locator("p.text-red-600");
  await expect(refused).toBeVisible();
  const said = await refused.textContent();

  await comeBackToTheTab(page);

  // The reason they are not in is not something to make them find out twice.
  await expect(refused).toHaveText(said ?? "");
  await expect(page.getByPlaceholder(/email/i)).toHaveValue("nobody-here@example.test");
  await context.close();
});

test("what is typed on a portal's sign-in card survives the tab coming back", async ({
  browser,
}) => {
  const { api, workspaceId, appId } = await freshApp();
  const opened = await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { config: { portalSignup: true } },
  });
  expect(opened.ok(), await opened.text()).toBeTruthy();

  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`/portal/${workspaceId}/${appId}`);
  await expect(page.getByTestId("portal-app-name")).toBeVisible();
  const email = page.locator('input[type="email"]');
  await email.fill("cass@example.test");
  await markFields(page);

  await comeBackToTheTab(page);

  await expect(email).toHaveValue("cass@example.test");
  await expect(email).toHaveAttribute("data-same-field", "yes");
  await context.close();
});

test("somebody signed in is not shown the sign-in form while the session is first read", async ({
  browser,
}) => {
  // The other half of the rule: until the session has been answered once,
  // nothing is decided and nothing is drawn. Watched for the whole load.
  const { api } = await freshApp();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.addInitScript(() => {
    const seen = window as unknown as { sawSignInForm: boolean };
    seen.sawSignInForm = false;
    new MutationObserver(() => {
      if (document.querySelector('input[type="password"]')) seen.sawSignInForm = true;
    }).observe(document, { childList: true, subtree: true });
  });
  // The first read is given time to be seen.
  await page.route("**/api/auth/get-session", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    await route.continue();
  });
  await page.goto("/");
  await expect(page.getByRole("button", { name: /sign out/i }).first()).toBeVisible();
  expect(
    await page.evaluate(() => (window as unknown as { sawSignInForm: boolean }).sawSignInForm),
    "the sign-in form was drawn for somebody who was signed in",
  ).toBe(false);
  await context.close();
});
