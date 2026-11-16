import { expect, test } from "./fixtures";
import { createField, dataOf, freshApp } from "./helpers";

/**
 * The record form, and what a maker can say on it (B81).
 *
 * Four things legacy had and the reboot did not: a new record entered in a
 * form rather than in a row of the table; a description, a unit and a line of
 * help on a field; fields that can be put in a different order; and a default
 * that can be changed after the field exists.
 */

async function stockroom() {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Item");
  const weight = await createField(api, workspaceId, appId, tableId, "number", "Weight", {
    description: "Net, without packaging",
    unit: "kg",
    help: "Weigh it dry.",
  });
  const shelf = await createField(api, workspaceId, appId, tableId, "text", "Shelf");
  return { api, workspaceId, appId, tableId, name, weight, shelf };
}

test("a new record is entered in a labelled form that says what each field is for", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId, name, weight } = await stockroom();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}/t/${tableId}`);

  // The column says what it is measured in, without opening anything.
  await expect(page.getByRole("columnheader", { name: /Weight\s*\(kg\)/ })).toBeVisible();

  await page.getByRole("button", { name: "New entry" }).click();
  // A form, not a row: nothing to type into inside the table itself.
  await expect(page.locator("tbody input, tbody textarea")).toHaveCount(0);
  await expect(page.getByText("Net, without packaging")).toBeVisible();
  await expect(page.getByText("Weigh it dry.")).toBeVisible();

  await page.getByLabel(/^Item/).fill("Anvil");
  await page.getByLabel(/^Weight/).fill("42");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("cell", { name: "Anvil" })).toBeVisible();

  const listed = await api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/entries?typeId=${tableId}`,
  );
  const [row] = (await listed.json()) as { data: Record<string, unknown> }[];
  expect(dataOf(row!)[name.id]).toBe("Anvil");
  expect(dataOf(row!)[weight.id]).toBe(42);

  await context.close();
});

test("a maker writes the description, unit and default, and they reach the form", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId, shelf } = await stockroom();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}/t/${tableId}?edit=schema`);

  await page
    .getByTestId("edit-drawer")
    .getByTitle(/Edit this field/)
    .filter({ hasText: "Shelf" })
    .click();
  const editor = page.getByTestId("field-editor");
  await editor.getByTestId("field-description").fill("Where it lives in the stockroom");
  await editor.getByTestId("field-unit").fill("row");
  await editor.getByTestId("field-default").fill("A1");
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await expect(editor).toHaveCount(0);
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "New entry" }).click();
  await expect(page.getByText("Where it lives in the stockroom")).toBeVisible();
  await page.getByLabel(/^Item/).fill("Vice");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("cell", { name: "Vice" })).toBeVisible();

  // The default was changed after the field existed, and a record made
  // without touching the field carries it.
  const listed = await api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/entries?typeId=${tableId}`,
  );
  const [row] = (await listed.json()) as { data: Record<string, unknown> }[];
  expect(dataOf(row!)[shelf.id]).toBe("A1");

  await context.close();
});

test("a field can be moved, and the form and the table follow", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await stockroom();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}/t/${tableId}?edit=schema`);

  // Item, Weight, Shelf → Shelf first. Two presses, and every field here was
  // created with the same default order, which is the case a naive swap of
  // two neighbours' numbers does nothing for.
  await page
    .getByTestId("edit-drawer")
    .getByTitle(/Edit this field/)
    .filter({ hasText: "Shelf" })
    .click();
  const earlier = page.getByTestId("field-move-earlier");
  await earlier.click();
  await expect(earlier).toBeEnabled();
  await earlier.click();
  await expect(earlier).toBeDisabled();

  const fields = (await (
    await api.get(`/api/workspaces/${workspaceId}/applications/${appId}/types`)
  ).json()) as { name: string; parentId: string | null }[];
  expect(fields.filter((node) => node.parentId === tableId).map((node) => node.name)).toEqual([
    "Shelf",
    "Item",
    "Weight",
  ]);

  await page.keyboard.press("Escape");
  await page.reload();
  const headers = page.getByRole("columnheader");
  await expect(headers.filter({ hasText: /Shelf|Item|Weight/ })).toHaveText([
    /Shelf/,
    /Item/,
    /Weight/,
  ]);

  await context.close();
});

test("a maker sets a field's width and starts a section, and the form and the record follow", async ({
  browser,
}) => {
  // B86. Item, Weight and Shelf start as three halves of a row.
  const { api, workspaceId, appId, tableId, name } = await stockroom();
  const created = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/entries`, {
    data: { typeId: tableId, data: { [name.id]: "Anvil" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id: entryId } = (await created.json()) as { id: string };

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}/t/${tableId}?edit=schema`);
  const drawer = page.getByTestId("edit-drawer");
  const editor = page.getByTestId("field-editor");

  // Item takes the whole row…
  await drawer
    .getByTitle(/Edit this field/)
    .filter({ hasText: "Item" })
    .click();
  await editor.getByTestId("field-width").selectOption("full");
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await expect(editor).toHaveCount(0);

  // …and Weight starts a section called "Storage".
  await drawer
    .getByTitle(/Edit this field/)
    .filter({ hasText: "Weight" })
    .click();
  await editor.getByTestId("field-section").fill("Storage");
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await expect(editor).toHaveCount(0);
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "New entry" }).click();
  await expect(page.getByRole("heading", { name: "Storage" })).toBeVisible();
  const widthOf = async (label: RegExp) =>
    (await page.getByLabel(label).evaluate((input) => input.closest("label")?.clientWidth)) ?? 0;
  const item = await widthOf(/^Item/);
  const weight = await widthOf(/^Weight/);
  expect(item, "a full-width field is about two halves wide").toBeGreaterThan(weight * 1.8);
  // The section sits between them: under Item, above Weight.
  const heading = await page.getByRole("heading", { name: "Storage" }).boundingBox();
  const itemBox = await page.getByLabel(/^Item/).boundingBox();
  const weightBox = await page.getByLabel(/^Weight/).boundingBox();
  expect(heading!.y).toBeGreaterThan(itemBox!.y);
  expect(heading!.y).toBeLessThan(weightBox!.y);

  // The record's own page reads in the same arrangement.
  await page.goto(`/w/${workspaceId}/a/${appId}/t/${tableId}/e/${entryId}`);
  await expect(page.getByRole("heading", { name: "Storage" })).toBeVisible();

  await context.close();
});
