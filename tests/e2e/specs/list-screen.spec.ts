import { devices } from "@playwright/test";
import { expect, test } from "./fixtures";
import { createField, entryPath, freshApp, openDisplayMenu } from "./helpers";

/**
 * B84 — the list screen, with less on it.
 *
 * A row carried five links and the toolbar three controls nobody uses twice a
 * day; a list of eight records sat under a pager with five disabled buttons.
 * This pins what replaced them: one menu for how the list is drawn, one menu
 * per row with a confirmation in front of Delete, the record's name as the
 * way to open it, and no pager where there is one page.
 */

async function shortList(count = 3) {
  const app = await freshApp();
  const { api, workspaceId, appId, tableId } = app;
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  for (let index = 1; index <= count; index += 1) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [name.id]: `Row ${String(index).padStart(2, "0")}` } },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
  }
  return { ...app, name, address: `/w/${workspaceId}/a/${appId}/t/${tableId}` };
}

test("one page has no pager; more than one does", async ({ browser }) => {
  const { api, address } = await shortList(12);
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();

  await page.goto(address);
  await expect(page.getByText("12 records").first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Page number" })).toHaveCount(0);
  await expect(page.getByTitle("Next page")).toHaveCount(0);

  // Ten to a page: now there is somewhere to go.
  await openDisplayMenu(page);
  await page.getByTitle("Rows per page").getByRole("combobox").selectOption("10");
  await expect(page.getByRole("textbox", { name: "Page number" }).first()).toBeVisible();

  await context.close();
});

test("a row offers Open and Edit, and the rest behind one menu", async ({ browser }) => {
  const { api, address } = await shortList(1);
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(address);
  await expect(page.getByRole("cell", { name: "Row 01" })).toBeVisible();

  // In the row itself: nothing that changes or removes the record in place.
  const row = page.locator("tbody tr").first();
  await expect(row.getByRole("button", { name: /Quick edit|Form|Delete/ })).toHaveCount(0);

  await page.getByTestId("row-menu").click();
  for (const item of [/Quick edit/, /Form/, /Delete/]) {
    await expect(page.getByRole("menuitem", { name: item })).toBeVisible();
  }
  // Escape closes it without doing anything.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menuitem")).toHaveCount(0);

  await context.close();
});

test("Delete asks first, and No means no", async ({ browser }) => {
  const { api, workspaceId, appId, tableId, address } = await shortList(1);
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(address);
  const remaining = async () =>
    (
      (await (
        await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`)
      ).json()) as unknown[]
    ).length;

  page.once("dialog", (dialog) => void dialog.dismiss());
  await page.getByTestId("row-menu").click();
  await page.getByRole("menuitem", { name: /Delete/ }).click();
  await expect(page.getByRole("cell", { name: "Row 01" })).toBeVisible();
  expect(await remaining()).toBe(1);

  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByTestId("row-menu").click();
  await page.getByRole("menuitem", { name: /Delete/ }).click();
  await expect(page.getByRole("cell", { name: "Row 01" })).toHaveCount(0);
  await expect.poll(remaining).toBe(0);

  await context.close();
});

test("on a phone a record is a card, its name opens it, and the app's menu says where you are", async ({
  browser,
}) => {
  const { api, address } = await shortList(2);
  const context = await browser.newContext({
    ...devices["iPhone 13"],
    storageState: await api.storageState(),
  });
  const page = await context.newPage();
  await page.goto(address);

  // The button that unfolds the app's tables names the one being looked at;
  // it used to be a second bare ☰ under the shell's.
  const toggle = page.getByTestId("app-nav-toggle");
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).not.toHaveText("☰");

  // B85 — at this width a record is a card, not a row of a table that
  // scrolls sideways: one record whole, its fields by name, one menu.
  await expect(page.getByTestId("record-card")).toHaveCount(2);
  await expect(page.locator("table")).toHaveCount(0);
  const card = page.getByTestId("record-card").first();
  await card.getByTestId("row-menu").click();
  await expect(page.getByRole("menuitem", { name: /Form/ })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: /Delete/ })).toBeVisible();
  await page.keyboard.press("Escape");

  // The page is no wider than the phone: nothing to swipe sideways for.
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);

  // The card's heading opens the record.
  await page.getByTestId("open-record").first().click();
  await expect(page).toHaveURL(/[?&]entry=|\/e\//);

  await context.close();
});

test("a card unfolds the record's whole form, and edits made there are saved", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId, name, address } = await shortList(1);
  const context = await browser.newContext({
    ...devices["iPhone 13"],
    storageState: await api.storageState(),
  });
  const page = await context.newPage();
  await page.goto(address);

  await page.getByTestId("row-menu").first().click();
  await page.getByRole("menuitem", { name: /Form/ }).click();
  await page.getByLabel(/^Name/).fill("Row 01, from a phone");
  await expect(page.getByTestId("autosave-status")).toHaveAttribute("data-state", "saved");

  await expect
    .poll(async () => {
      const rows = (await (
        await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`)
      ).json()) as { data: Record<string, { value?: unknown }> }[];
      return rows[0]?.data[name.id]?.value;
    })
    .toBe("Row 01, from a phone");

  await context.close();
});
