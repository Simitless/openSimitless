import { expect, type Page, test } from "./fixtures";
import { createApp, createField, createTable, createWorkspace, entryPath, signUp } from "./helpers";

/**
 * B83 — a list as somebody left it, in the address (listAddress.ts).
 *
 * The translation is unit-tested. What needs a browser is the round trip a
 * person makes: sort and search a list, reload, and still be looking at it;
 * send the address to somebody whose browser has fetched nothing; and pick a
 * saved view without yesterday's search laid over it.
 */

// A list long enough to page draws its pager above and below the rows.
const pageNumber = (page: Page) => page.getByRole("textbox", { name: "Page number" }).first();
const firstCell = (page: Page) => page.locator("tbody tr").first().getByRole("cell").nth(1);

async function tasks() {
  const { api } = await signUp();
  const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const workspace = await createWorkspace(api, `Depot ${stamp}`);
  const application = await createApp(api, workspace.id, "Jobs");
  const table = await createTable(api, workspace.id, application.id, "Tasks");
  const title = await createField(api, workspace.id, application.id, table.id, "text", "Title");
  const area = await createField(api, workspace.id, application.id, table.id, "text", "Work area");
  // Twelve, so that a page size of ten leaves a second page with two on it.
  for (let index = 1; index <= 12; index += 1) {
    const created = await api.post(entryPath(workspace.id, application.id), {
      data: {
        typeId: table.id,
        data: {
          [title.id]: `Task ${String(index).padStart(2, "0")}`,
          [area.id]: index % 2 === 0 ? "Yard" : "Office",
        },
      },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
  }
  return {
    api,
    workspaceId: workspace.id,
    appId: application.id,
    tableId: table.id,
    address: `/w/depot-${stamp}/a/jobs/t/tasks`,
  };
}

test("a searched, sorted list is still that list after a reload", async ({ browser }) => {
  const { api, address } = await tasks();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(address);
  await expect(page.getByRole("cell", { name: "Task 01" })).toBeVisible();

  // Sort by Title, descending, from the column's own menu.
  await page.getByRole("columnheader", { name: /Title/ }).getByRole("button").click();
  await page
    .getByRole("button", { name: /Sort descending/ })
    .first()
    .click();
  await expect(page).toHaveURL(/[?&]sort=-title(&|$)/);
  await expect(firstCell(page)).toHaveText("Task 12");

  await page.getByPlaceholder("Search…").fill("Yard");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL(/[?&]q=Yard(&|$)/);
  await expect(page.getByText(/^6 results/)).toBeVisible();

  await page.reload();
  await expect(page.getByPlaceholder("Search…")).toHaveValue("Yard");
  await expect(page.getByText(/^6 results/)).toBeVisible();
  await expect(firstCell(page)).toHaveText("Task 12");

  await context.close();
});

test("an address that names a view opens it, in a browser that has fetched nothing", async ({
  browser,
}) => {
  const { api, address } = await tasks();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();

  // By name, as somebody would read it out: second page of ten, newest name
  // first, grouped by work area.
  await page.goto(`${address}?sort=-title&size=10&page=2`);
  await expect(pageNumber(page)).toHaveValue("2");
  await expect(page.locator("tbody tr")).toHaveCount(2);
  await expect(firstCell(page)).toHaveText("Task 02");

  await page.goto(`${address}?group=work-area`);
  // The Display menu's label names the grouping, so it shows without opening.
  await expect(page.getByTestId("display-menu")).toContainText("Work area");
  await expect(page.getByRole("cell", { name: "Office", exact: true }).first()).toBeVisible();

  // A field that does not exist is dropped, not an error and not a blank page.
  await page.goto(`${address}?sort=no-such-field`);
  await expect(page.getByRole("cell", { name: "Task 01" })).toBeVisible();

  await context.close();
});

test("changing what is searched goes back to the first page, and the address says so", async ({
  browser,
}) => {
  const { api, address } = await tasks();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`${address}?size=10&page=2`);
  await expect(pageNumber(page)).toHaveValue("2");

  await page.getByPlaceholder("Search…").fill("Task");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(pageNumber(page)).toHaveValue("1");
  await expect(page).not.toHaveURL(/[?&]page=/);
  await expect(page).toHaveURL(/[?&]size=10(&|$)/);

  await context.close();
});

test("picking a saved view shows that view, not the address's leftovers over it", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId, address } = await tasks();
  const saved = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives`,
    { data: { typeId: tableId, name: "Everything", viewKind: "table", config: {} } },
  );
  expect(saved.ok(), await saved.text()).toBeTruthy();

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`${address}?q=Yard&sort=-title`);
  await expect(page.getByText(/^6 results/)).toBeVisible();

  await page.getByTitle("Perspectives — saved views of this data").click();
  await page.getByRole("button", { name: "Everything" }).click();
  await expect(page.getByText("12 records")).toBeVisible();
  await expect(page.getByPlaceholder("Search…")).toHaveValue("");
  await expect(page).not.toHaveURL(/[?&](q|sort)=/);
  await expect(page).toHaveURL(/[?&]ppv=/);

  await context.close();
});
