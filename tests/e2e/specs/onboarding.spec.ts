import { expect, test } from "@playwright/test";
import { createField, freshApp, openSettingsSection, signUp } from "./helpers";

/**
 * The pre-launch fresh-eyes sweep, kept as assertions.
 *
 * All four were found by walking the product as somebody meeting it for the
 * first time rather than as somebody who built it — three of them on the
 * first two screens a new account sees, which is exactly where a dead end
 * costs the most and where the people who work on the code look the least.
 * The fourth is the operator's settings page, which nobody meets fresh twice.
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

  // …and the AI panel is not the biggest thing on the screen while it is.
  // "Ask a question about this data type's records" over a table that cannot
  // hold a record was the most prominent element on the first screen every
  // new table shows. It comes back the moment there is something to ask about
  // — asserted below, so this stays a statement about emptiness rather than
  // about the feature.
  await expect(page.getByRole("heading", { name: /ask ai/i })).toHaveCount(0);

  await cta.click();
  // It opens the schema editor, where fields actually get added.
  await expect(page.getByPlaceholder(/field name/i).first()).toBeVisible({ timeout: 15_000 });
  await context.close();
});

test("the AI panel returns as soon as the table has a field to ask about", async ({ browser }) => {
  // The deployment configures AI (`playwright.config.ts` sets AI_PROVIDER), so
  // the panel's own "not configured" guard is not what is being measured here.
  const { api, workspaceId, appId, tableId } = await freshApp();
  await createField(api, workspaceId, appId, tableId, "text", "Title");

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}`);
  const tour = page.getByRole("button", { name: /got it/i });
  if (await tour.isVisible().catch(() => false)) await tour.click();
  await page.getByRole("button", { name: /^🗂/ }).first().click();

  await expect(page.getByRole("heading", { name: /ask ai/i })).toBeVisible();
  await context.close();
});

test("workspace settings opens on what an admin came for, not on eleven expanded panels", async ({
  browser,
}) => {
  const { api, workspaceId } = await freshApp();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/settings`);

  // Every section's heading is readable at a glance — that is the point of the
  // change, so the headings themselves must never be what gets hidden.
  await expect(page.getByRole("heading", { name: /custom roles/i })).toBeVisible();
  await expect(page.getByRole("heading", { name: /plugins/i })).toBeVisible();

  // But their contents are not. The capability grid used to render its 25
  // checkboxes on arrival in every workspace, including the overwhelming
  // majority that have no custom role at all.
  await expect(page.getByTestId("new-role")).toHaveCount(0);
  await expect(page.getByTestId("plugin-url")).toHaveCount(0);

  // What an admin almost always came for is open already.
  await expect(page.getByRole("button", { name: /^invite$/i })).toBeVisible();

  // And the grid is one click away, behind a second click that says what it
  // is for — a person wanting a role will make both.
  await openSettingsSection(page, /custom roles/i);
  await page.getByTestId("new-role").click();
  await expect(page.getByPlaceholder(/new role name/i)).toBeVisible();

  await context.close();
});
