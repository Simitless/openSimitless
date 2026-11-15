import { expect, type Page, test } from "./fixtures";
import { createField, entryPath, freshApp, openDisplayMenu, openTable } from "./helpers";

/**
 * M18 — "Save as perspective" persists the table's own view state (sort, hidden
 * columns, group-by, page size), and loading the perspective restores it.
 *
 * Worth driving through the browser rather than the API, because the bug this
 * catches is not in the stored shape. `EntriesTable` owns sort/hidden/groupBy
 * in its own state and reports it upward through `onViewChange`; `EntriesArea`
 * holds the latest report and hands it to `createPerspective`. Two components,
 * a callback and a ref between them — a perspective that saves an empty view
 * state, or applies one the table then ignores, is a wiring failure that reads
 * perfectly at both ends.
 *
 * It was `test.fixme` from #87 — scaffolded before this environment could run a
 * database, against routes and selectors that never existed (`getByLabel(/group
 * by/i)`, `/workspaces/:id/applications/:id`). Rewritten against the real UI:
 * the column-header menu, the Columns dropdown, and the 🔭 Perspective menu.
 */

/** The column header button, which is also the menu trigger. */
const header = (page: Page, name: string) =>
  page.getByRole("button", { name: new RegExp(`^${name}`), exact: false }).first();

async function columnMenu(page: Page, field: string, item: RegExp) {
  await header(page, field).click();
  await page.getByRole("button", { name: item }).first().click();
}

test("a saved perspective restores sort, hidden columns and group-by", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");
  const priority = await createField(api, workspaceId, appId, tableId, "number", "Priority");
  const owner = await createField(api, workspaceId, appId, tableId, "text", "Owner");
  const path = entryPath(workspaceId, appId);
  for (const [t, p, o] of [
    ["Alpha", 3, "ana"],
    ["Bravo", 1, "bo"],
    ["Charlie", 2, "cy"],
    ["Delta", 1, "di"],
  ] as const) {
    const created = await api.post(path, {
      data: { typeId: tableId, data: { [title.id]: t, [priority.id]: p, [owner.id]: o } },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
  }

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await openTable(page, workspaceId, appId);
  await expect(page.getByText("Alpha")).toBeVisible({ timeout: 15_000 });

  // Build a view worth saving: sorted by Title descending, grouped by Priority,
  // with Owner hidden. Three different pieces of state, set three different
  // ways, so a perspective that only carried one of them still fails.
  await columnMenu(page, "Title", /Sort descending/);
  await columnMenu(page, "Priority", /Group by this field/);
  await columnMenu(page, "Owner", /Hide column/);

  await expect(header(page, "Owner")).toHaveCount(0);
  await openDisplayMenu(page);
  await expect(page.getByTitle("Group rows by a field")).toHaveValue(priority.id);

  // Save it. The name comes through window.prompt, so the dialog handler has
  // to be armed before the click that opens it.
  page.once("dialog", (dialog) => dialog.accept("My View"));
  await page.getByTitle("Perspectives — saved views of this data").click();
  await page.getByRole("button", { name: /Save current as perspective/ }).click();
  await expect(page.getByText("My View")).toBeVisible({ timeout: 10_000 });

  // Back to a clean table: everything above is component state, so this is
  // what makes the restore below mean something.
  await openTable(page, workspaceId, appId);
  await expect(page.getByText("Alpha")).toBeVisible({ timeout: 15_000 });
  await expect(header(page, "Owner")).toHaveCount(1);
  await openDisplayMenu(page);
  await expect(page.getByTitle("Group rows by a field")).toHaveValue("");

  // Load the perspective.
  await page.getByTitle("Perspectives — saved views of this data").click();
  await page.getByRole("button", { name: "My View", exact: true }).click();

  // All three pieces come back.
  await expect(header(page, "Owner")).toHaveCount(0);
  await openDisplayMenu(page);
  await expect(page.getByTitle("Group rows by a field")).toHaveValue(priority.id);
  await expect(header(page, "Title")).toContainText("↓");

  // And the rows are actually in that order — grouping sorts by the grouped
  // field first, so Priority 1 leads, and within it Title descending puts
  // Delta before Bravo. Asserting the order rather than the controls is what
  // distinguishes "the perspective restored the state" from "the table redrew
  // the chrome".
  //
  // `toHaveText` over an array rather than `allInnerTexts()`: the snapshot
  // reader does not retry, and loading a perspective refetches, so on a loaded
  // machine it reads an empty tbody and reports it as a wrong order. This
  // polls until the table settles, which is the assertion actually intended.
  await expect(page.locator("tbody tr td:nth-child(2)")).toHaveText(
    ["Delta", "Bravo", "Charlie", "Alpha"],
    { timeout: 15_000 },
  );

  await context.close();
});
