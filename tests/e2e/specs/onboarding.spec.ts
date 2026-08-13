import { expect, test } from "@playwright/test";
import { freshApp, signUp } from "./helpers";

/**
 * The pre-launch fresh-eyes sweep, kept as assertions.
 *
 * Both of these were found by walking the product as somebody meeting it for
 * the first time rather than as somebody who built it, and both are on the
 * first two screens a new account sees — which is exactly where a dead end
 * costs the most and where the people who work on the code look the least.
 */

test("a brand-new account is not shown an empty box where its workspaces would be", async ({
  browser,
}) => {
  const { api } = await signUp();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /welcome to simitless/i })).toBeVisible();
  // The list is bordered once it holds something. Empty, it was a rule across
  // the page framing nothing — the first thing the product ever showed.
  await expect(page.locator("ul.border")).toHaveCount(0);
  await context.close();
});

test("a table with no fields offers the way to add one, rather than pointing at nothing", async ({
  browser,
}) => {
  const { api, workspaceId, appId } = await freshApp();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}`);
  const tour = page.getByRole("button", { name: /got it/i });
  if (await tour.isVisible().catch(() => false)) await tour.click();
  await page.getByRole("button", { name: /^🗂/ }).first().click();

  // It used to read "Add a field above to start entering data" — and the only
  // thing above that adds a field is an unlabelled 🛠 at the far right of the
  // toolbar, with its meaning in a `title`. The instruction was true and
  // unfollowable.
  const cta = page.getByTestId("empty-table-add-field");
  await expect(cta).toBeVisible();
  await cta.click();
  // It opens the schema editor, where fields actually get added.
  await expect(page.getByPlaceholder(/field name/i).first()).toBeVisible({ timeout: 15_000 });
  await context.close();
});
