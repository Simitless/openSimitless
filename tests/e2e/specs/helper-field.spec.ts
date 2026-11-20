import { expect, type Page, test } from "./fixtures";
import { createField, dataOf, entryPath, freshApp } from "./helpers";

/**
 * B15 — a helper field: one that holds a value without appearing on the form
 * or in the table.
 *
 * Two claims, and the second matters more than the first. It **is** off the
 * screen: a subtotal a formula needs is not something to scroll past. It is
 * **not** a permission: the value is still in the API and still in an export,
 * because the thing that withholds a value from a reader is the field's read
 * ACL. A maker who ticks this expecting the other one has hidden nothing, and
 * a test that only checked the hiding would let that misunderstanding ship.
 */

async function aTableWithAHelper() {
  const app = await freshApp();
  const { api, workspaceId, appId, tableId } = app;
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  // The control: an identical field left alone, so the assertion below is
  // about the flag rather than about number fields not being columns.
  const shown = await createField(api, workspaceId, appId, tableId, "number", "Visible total");
  const working = await createField(api, workspaceId, appId, tableId, "number", "Working total");
  const marked = await api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${working.id}`,
    { data: { config: { hidden: true } } },
  );
  expect(marked.ok(), await marked.text()).toBeTruthy();

  const created = await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: tableId,
      data: { [name.id]: "Order 1", [shown.id]: 7, [working.id]: 42 },
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  return { ...app, nameField: name.id, shownField: shown.id, helperField: working.id };
}

test("a helper field keeps its value everywhere except the screen", async () => {
  const { api, workspaceId, appId, tableId, helperField } = await aTableWithAHelper();

  // Still in the API read, in full. Hiding is tidying, not secrecy — and a
  // formula, a workflow or an integration reading this field must not care
  // that somebody tidied the form.
  const listed = await api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/entries?typeId=${tableId}`,
  );
  expect(listed.ok(), await listed.text()).toBeTruthy();
  const rows = (await listed.json()) as { data: Record<string, unknown> }[];
  expect(rows).toHaveLength(1);
  expect(dataOf(rows[0] as { data: Record<string, unknown> })[helperField]).toBe(42);

  // Still writable through the API, for the same reason.
  const entryId = (rows[0] as unknown as { id: string }).id;
  const patched = await api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}?typeId=${tableId}`,
    { data: { data: { [helperField]: 43 } } },
  );
  expect(patched.ok(), await patched.text()).toBeTruthy();
});

test("a helper field is off the form and out of the table", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await aTableWithAHelper();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}/t/${tableId}`);

  // The control field — same kind, same table, flag not set — is a column.
  // Without it, "Working total is absent" would also pass if no number field
  // were ever a column.
  await expect(page.getByRole("columnheader", { name: "Visible total" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Working total" })).toBeHidden();

  await context.close();
});

/** Pick a display type from the toolbar's "Display as" menu (see selection-shared.spec.ts). */
async function switchView(page: Page, name: string): Promise<void> {
  await page.getByTitle("Display as").click();
  await page
    .getByTestId("view-picker")
    .getByRole("button", { name: new RegExp(`\\s${name}$`) })
    .click();
}

/**
 * B108 — "off the form and out of the table" left two places a record's
 * fields are shown: the record itself, read, and every view that is not the
 * table. A helper was gone while a record was edited and back when it was
 * read; and on a card, which lists each field by name.
 */
test("a helper field is not shown when its record is read", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await aTableWithAHelper();
  const listed = await api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/entries?typeId=${tableId}`,
  );
  const [{ id }] = (await listed.json()) as { id: string }[];
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}/t/${tableId}/e/${id}`);

  // The control is there, so the absence below is about the flag.
  await expect(page.getByText("Visible total")).toBeVisible();
  await expect(page.getByText("Working total")).toHaveCount(0);

  // And the same record opened over its table.
  await page.goto(`/w/${workspaceId}/a/${appId}/t/${tableId}`);
  await page.getByRole("button", { name: "View" }).first().click();
  const popup = page.getByRole("dialog");
  await expect(popup.getByText("Visible total")).toBeVisible();
  await expect(popup.getByText("Working total")).toHaveCount(0);

  await context.close();
});

test("a helper field is not on a card", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await aTableWithAHelper();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}/t/${tableId}`);
  await switchView(page, "Cards");

  const card = page.getByTestId("entry-card").first();
  await expect(card).toContainText("Order 1");
  await expect(card).toContainText("Visible total");
  await expect(card).not.toContainText("Working total");

  await context.close();
});
