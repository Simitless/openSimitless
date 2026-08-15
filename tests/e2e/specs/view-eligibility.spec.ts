import { type Browser, expect, test } from "@playwright/test";
import { createField, entryPath, freshApp } from "./helpers";

/**
 * M43 item 8 — the display picker offers only views the table can feed
 * (legacy `eligibleDisplayAs`), and the maker's stored default view is how
 * the table opens (legacy per-type `as`), with the picker a transient
 * override on top.
 */

async function openTable(
  browser: Browser,
  api: Awaited<ReturnType<typeof freshApp>>["api"],
  url: string,
) {
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(url);
  const tour = page.getByRole("button", { name: /got it/i });
  if (await tour.isVisible().catch(() => false)) await tour.click();
  await page.getByRole("button", { name: /^🗂/ }).first().click();
  return { context, page };
}

test("the picker offers a view only once the table has the field it needs", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");
  await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [title.id]: "row" } },
  });

  const { context, page } = await openTable(browser, api, `/w/${workspaceId}/a/${appId}`);
  await expect(page.getByText("row")).toBeVisible();

  // Text-only table: no calendar, no map, no gallery in the picker — but
  // always-eligible kinds (cards) stay.
  await page.getByTitle("Display as").click();
  const picker = page.getByTestId("view-picker");
  await expect(picker.getByRole("button", { name: /Cards$/ })).toBeVisible();
  await expect(picker.getByRole("button", { name: /Calendar$/ })).toHaveCount(0);
  await expect(picker.getByRole("button", { name: /Map$/ })).toHaveCount(0);
  await expect(picker.getByRole("button", { name: /Gallery$/ })).toHaveCount(0);

  // A date field makes the calendar worth offering — and nothing else new.
  await createField(api, workspaceId, appId, tableId, "date", "Due");
  await page.reload();
  await page.getByRole("button", { name: /^🗂/ }).first().click();
  await page.getByTitle("Display as").click();
  await expect(picker.getByRole("button", { name: /Calendar$/ })).toBeVisible();
  await expect(picker.getByRole("button", { name: /Map$/ })).toHaveCount(0);

  await context.close();
});

test("the stored default view is how the table opens for everyone", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");
  await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [title.id]: "the card" } },
  });
  // The config write the schema panel's new select performs, done at the API
  // level so this test is about the OPENING, not about clicking a select.
  const stored = await api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}`,
    { data: { config: { defaultView: "cards" } } },
  );
  expect(stored.ok(), await stored.text()).toBeTruthy();

  const { context, page } = await openTable(browser, api, `/w/${workspaceId}/a/${appId}`);

  // Cards render the record without a table: the record is visible and no
  // table header exists — the table would have one.
  await expect(page.getByText("the card")).toBeVisible();
  await expect(page.locator("table thead")).toHaveCount(0);

  await context.close();
});
