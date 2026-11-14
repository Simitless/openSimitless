import { type Browser, expect, test } from "./fixtures";
import { createField, entryPath, freshApp } from "./helpers";

/**
 * B15 — the legacy popup record editor. The whole point (per the product
 * request this shipped from): opening a record for editing must not lose
 * the underlying list's search/filter/scroll state, because it never
 * navigates away — `EntriesTable` stays mounted under the popup the whole
 * time (query-string only, mirroring legacy's `Router.setQueryParam`).
 */
async function openTable(browser: Browser, api: Parameters<typeof createField>[0], url: string) {
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(url);
  await page.getByRole("button", { name: /got it/i }).click();
  await page.getByRole("button", { name: /^🗂/ }).first().click();
  return { context, page };
}

test("editing in the popup keeps the underlying search applied, and updates the row", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");

  for (const name of ["Alpha", "Beta", "Gamma"]) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [title.id]: name } },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
  }

  const { context, page } = await openTable(browser, api, `/w/${workspaceId}/a/${appId}`);
  await expect(page.getByText("Alpha")).toBeVisible();

  // Narrow the list — this is the state that must survive.
  await page.getByPlaceholder("Search…").fill("Alpha");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByText("Beta")).toHaveCount(0);
  await expect(page.getByText("Alpha")).toBeVisible();

  // Default popMode is "combined": both a View and an Edit control. Exact
  // match — "Edit" would otherwise also match the row's "Quick edit" button.
  await page
    .getByRole("row", { name: /Alpha/ })
    .getByRole("button", { name: "Edit", exact: true })
    .click();

  // The popup is up — table.name in its header, EntryFormPanel's Done button
  // (an existing record saves as it is edited, B82) — and the list is still
  // there, dimmed, underneath.
  await expect(page.getByTestId("autosave-done")).toBeVisible();
  await expect(page).toHaveURL(/[?&]entry=/);
  await expect(page).toHaveURL(/[?&]mode=edit/);

  await page.getByLabel("Title").fill("Alpha-edited");
  await expect(page.getByTestId("autosave-status")).toHaveAttribute("data-state", "saved");
  await page.getByTestId("autosave-done").click();

  // Done returns to view mode within the SAME popup (not forced edit) —
  // wait for that transition (the button unmounting) rather than for
  // "Alpha-edited" text, which is ambiguous here: the record's <h2> title
  // mirrors this table's only text field, so it shows twice inside the
  // popup alone (header + field value) before the row underneath even
  // refetches.
  await expect(page.getByTestId("autosave-done")).toHaveCount(0);
  await page.getByTitle("Close").click();

  // The popup is gone, the URL's popup params are gone, and — the actual
  // point — the search box still reads "Alpha": the table never remounted.
  await expect(page.getByTestId("autosave-done")).toHaveCount(0);
  await expect(page).not.toHaveURL(/[?&]entry=/);
  await expect(page.getByPlaceholder("Search…")).toHaveValue("Alpha");
  await expect(page.getByText("Alpha-edited")).toBeVisible();

  await context.close();
});

test("duplicate creates a copy and openScreen=full bypasses the popup entirely", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [title.id]: "Original" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();

  const { context, page } = await openTable(browser, api, `/w/${workspaceId}/a/${appId}`);
  await expect(page.getByText("Original")).toBeVisible();

  await page
    .getByRole("row", { name: /Original/ })
    .getByRole("button", { name: "View" })
    .click();
  await page.getByRole("button", { name: /Duplicate/ }).click();
  // The popup switches to the new entry in place (no navigation, same
  // popup); the underlying (still-mounted) table refetches too, so its
  // count goes from 1 to 2 — a genuine new row, not just a re-displayed one.
  await expect(page.getByText("2 records").first()).toBeVisible();
  await page.getByTitle("Close").click();

  // openScreen="full": no popup at all, "Open" is a real navigation link.
  const patched = await api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}`,
    { data: { config: { openScreen: "full" } } },
  );
  expect(patched.ok(), await patched.text()).toBeTruthy();
  await page.reload();
  await page.getByRole("button", { name: /^🗂/ }).first().click();
  // Two rows now (the original + the duplicate from above), both titled
  // "Original" — either is fine for checking the full-screen link behaviour.
  await expect(page.getByText("Original").first()).toBeVisible();

  await page
    .getByRole("row", { name: /Original/ })
    .first()
    .getByRole("link", { name: "Open" })
    .click();
  await expect(page).toHaveURL(/\/e\//);
  await expect(page.getByRole("button", { name: "Save" })).toHaveCount(0);

  await context.close();
});
