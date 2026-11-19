import { type APIRequestContext, type Browser, expect, test } from "@playwright/test";
import { createField, createTable, freshApp } from "./helpers";

/**
 * B100 — a table opened from the sidebar used to inherit the table that was
 * on screen before it: the records area was reused, so the first table's
 * saved view stayed in force (its kind, its filters), the second table's own
 * default was never applied, and the address went on naming the first
 * table's view.
 */
async function savedView(
  api: APIRequestContext,
  base: string,
  typeId: string,
  name: string,
  options: { viewKind?: string; isDefault?: boolean } = {},
): Promise<string> {
  const made = await api.post(`${base}/perspectives`, {
    data: { typeId, name, viewKind: options.viewKind ?? "table", config: {} },
  });
  expect(made.ok(), await made.text()).toBeTruthy();
  const { id } = (await made.json()) as { id: string };
  if (options.isDefault) {
    const marked = await api.post(`${base}/perspectives/${id}/default`, { data: {} });
    expect(marked.ok(), await marked.text()).toBeTruthy();
  }
  return id;
}

async function twoTables(browser: Browser) {
  const { api, workspaceId, appId, tableId: first } = await freshApp();
  await createField(api, workspaceId, appId, first, "text", "Name");
  const { id: second } = await createTable(api, workspaceId, appId);
  await createField(api, workspaceId, appId, second, "text", "Title");
  const base = `/api/workspaces/${workspaceId}/applications/${appId}`;
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  const home = `/w/${workspaceId}/a/${appId}`;
  return { api, base, context, page, home, first, second };
}

/** The view picker, which names the saved view in force. */
const picker = (page: import("@playwright/test").Page) =>
  page.getByRole("button", { name: /🔭/ }).first();

test("a table opened from the sidebar is drawn with its own default view", async ({ browser }) => {
  const { api, base, context, page, home, first, second } = await twoTables(browser);
  await savedView(api, base, first, "ViewOfFirst", { isDefault: true });
  const ofSecond = await savedView(api, base, second, "ViewOfSecond", { isDefault: true });

  await page.goto(`${home}/t/${first}`);
  await expect(picker(page)).toContainText("ViewOfFirst");

  await page.getByRole("link", { name: /^🗂/ }).nth(1).click();
  await expect(picker(page)).toContainText("ViewOfSecond");
  // And the address names the view that is on screen, so it can be shared.
  await expect(page).toHaveURL(new RegExp(`[?&]ppv=${ofSecond}`));
  await context.close();
});

test("a table with no saved views does not borrow the last table's", async ({ browser }) => {
  const { api, base, context, page, home, first } = await twoTables(browser);
  const ofFirst = await savedView(api, base, first, "AsCards", {
    viewKind: "cards",
    isDefault: true,
  });

  await page.goto(`${home}/t/${first}`);
  await expect(picker(page)).toContainText("AsCards");
  await expect(page).toHaveURL(new RegExp(`[?&]ppv=${ofFirst}`));

  await page.getByRole("link", { name: /^🗂/ }).nth(1).click();
  // Its own kind of view — a table, with its own column — not the cards.
  await expect(page.getByRole("columnheader", { name: /Title/ })).toBeVisible();
  await expect(picker(page)).not.toContainText("AsCards");
  await expect(page).not.toHaveURL(/[?&]ppv=/);
  await context.close();
});

test("a view named on the app's front page still opens with the table it belongs to", async ({
  browser,
}) => {
  const { api, base, context, page, home, second } = await twoTables(browser);
  await savedView(api, base, second, "ViewOfSecond", { isDefault: true });
  const other = await savedView(api, base, second, "TheOther");

  // What B17 promised and the sidebar must go on doing: the view in the
  // address travels with the click that opens its table.
  await page.goto(`${home}?ppv=${other}`);
  await page.getByRole("link", { name: /^🗂/ }).nth(1).click();
  await expect(picker(page)).toContainText("TheOther");
  await expect(page).toHaveURL(new RegExp(`[?&]ppv=${other}`));
  await context.close();
});

test("an address that names another table's view loses it", async ({ browser }) => {
  const { api, base, context, page, home, first, second } = await twoTables(browser);
  const ofFirst = await savedView(api, base, first, "ViewOfFirst");

  await page.goto(`${home}/t/${second}?ppv=${ofFirst}`);
  await expect(page.getByRole("columnheader", { name: /Title/ })).toBeVisible();
  await expect(page).not.toHaveURL(/[?&]ppv=/);
  await context.close();
});
