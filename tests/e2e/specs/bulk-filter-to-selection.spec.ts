import { type Browser, expect, test } from "@playwright/test";
import { createField, entryPath, freshApp } from "./helpers";

/**
 * B18 — legacy `event_toggleFilterInSelected`: collapse the table to only the
 * ticked rows. `select-all-matching.spec.ts` covers the id-list mechanics
 * this reuses; this is the maker-facing toggle in `BulkBar`.
 */
async function openTable(browser: Browser, api: Parameters<typeof createField>[0], url: string) {
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(url);
  return { context, page };
}

test("Show only selected narrows the table, and toggling off restores it", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");

  for (const name of ["Alpha", "Beta", "Gamma"]) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [title.id]: name } },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
  }

  const { context, page } = await openTable(browser, api, `/w/${workspaceId}/a/${appId}`);
  await page.getByRole("button", { name: /got it/i }).click();
  await page.getByRole("button", { name: /^🗂/ }).first().click();
  await expect(page.getByText("Alpha")).toBeVisible();

  // Tick Alpha and Gamma, leave Beta unticked.
  await page.getByRole("row", { name: /Alpha/ }).getByRole("checkbox").check();
  await page.getByRole("row", { name: /Gamma/ }).getByRole("checkbox").check();
  await expect(page.getByText("2 selected")).toBeVisible();

  await page.getByRole("button", { name: "Show only selected" }).click();
  await expect(page.getByText("Alpha")).toBeVisible();
  await expect(page.getByText("Gamma")).toBeVisible();
  await expect(page.getByText("Beta")).toHaveCount(0);

  // Toggling off restores the normal (unfiltered) view.
  await page.getByRole("button", { name: /showing only selected/i }).click();
  await expect(page.getByText("Beta")).toBeVisible();

  // Clearing the selection also drops the filter, even if it was still on
  // (Alpha and Gamma are still ticked from before — toggling off above only
  // hid the filter, it didn't clear the selection).
  await page.getByRole("button", { name: "Show only selected" }).click();
  await expect(page.getByText("Beta")).toHaveCount(0);
  await page.getByRole("button", { name: "Clear selection" }).click();
  await expect(page.getByText("Beta")).toBeVisible();
  await expect(page.getByText("Alpha")).toBeVisible();
  await expect(page.getByText("Gamma")).toBeVisible();

  await context.close();
});
