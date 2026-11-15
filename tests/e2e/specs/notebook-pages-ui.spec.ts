import { expect, test } from "./fixtures";
import { freshApp } from "./helpers";

/**
 * M60 P1: the sidebar "Pages" section and the page editor screen, driven
 * through a real browser — the API-level behaviour (nesting, cascade delete,
 * ACL) is pinned in `notebook-pages.spec.ts`; this is the maker-facing wiring
 * on top of it (the `page`-kind type is created on demand from the sidebar's
 * "+" form, not by any setup call here).
 *
 * The page screen (`/pages/$pageId`) is its own top-level route, like a
 * record's own screen — it does not render the app sidebar, so "the sidebar
 * shows it" is asserted back on the app screen, not while sitting on the page.
 */
test("creating a page from the sidebar, editing it, and nesting a sub-page", async ({
  browser,
}) => {
  const { api, workspaceId, appId } = await freshApp();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}`);

  // The sidebar's "+" button carries only a tooltip, not accessible text — the
  // placeholder input plus Enter is the reliable way to submit this form.
  await page.getByPlaceholder("New page").fill("Handbook");
  await page.getByPlaceholder("New page").press("Enter");

  // Creating the type + the field-qualified entry is two round trips; land on
  // the new page's own screen once both are done.
  await expect(page).toHaveURL(/\/pages\//);
  await expect(page.getByRole("heading", { name: "Handbook" })).toBeVisible();

  // Add a sub-page from within the page screen.
  await page.getByRole("button", { name: "+ Add sub-page" }).click();
  await expect(page).toHaveURL(/\/pages\//);
  await expect(page.getByRole("heading", { name: "Untitled" })).toBeVisible();

  // Rename it. A page saves as it is typed (B82) — there is nothing to press,
  // and the heading above the form, which shows what is stored, follows.
  await page.getByLabel("Title").fill("Onboarding");
  await expect(page.getByTestId("autosave-status")).toHaveAttribute("data-state", "saved");
  await expect(page.getByRole("button", { name: "Save", exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Onboarding" })).toBeVisible();

  // Back on the app screen, the sidebar tree lists both pages.
  await page.getByRole("link", { name: /back to app/i }).click();
  // The address is written in names once they are known, so match its shape
  // rather than the ids the spec holds.
  await expect(page).toHaveURL(/\/w\/[^/]+\/a\/[^/]+$/);
  await expect(page.getByRole("link", { name: /Handbook/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Onboarding/ })).toBeVisible();

  // Opening the parent again shows the sub-page in its own list too.
  await page.getByRole("link", { name: /Handbook/ }).click();
  await expect(page.getByRole("link", { name: /Onboarding/ })).toBeVisible();

  await context.close();
});
