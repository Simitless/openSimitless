import { expect, test } from "./fixtures";
import { createField, dataOf, entryPath, freshApp } from "./helpers";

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

test("neighbours in a row line up, whatever one of them has above its input", async ({
  browser,
}) => {
  // Weight has a description and Item does not. Each field used to stack on
  // its own, so Weight's input sat a line lower than Item's beside it.
  const { api, workspaceId, appId, tableId } = await stockroom();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}/t/${tableId}`);
  await page.getByRole("button", { name: "New entry" }).click();
  await expect(page.getByText("Net, without packaging")).toBeVisible();

  const item = await page.getByLabel(/^Item/).boundingBox();
  const weight = await page.getByLabel(/^Weight/).boundingBox();
  expect(Math.abs(item!.y - weight!.y), "the two inputs start at the same height").toBeLessThan(2);
  // …and it is Item that was moved down to meet Weight, not the description
  // that was squeezed out.
  expect(weight!.x).toBeGreaterThan(item!.x);

  await context.close();
});

test("a field's name can be taken off the form without taking it off the field", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await stockroom();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}/t/${tableId}?edit=schema`);
  const drawer = page.getByTestId("edit-drawer");
  const editor = page.getByTestId("field-editor");

  await drawer
    .getByTitle(/Edit this field/)
    .filter({ hasText: "Shelf" })
    .click();
  await editor.getByTestId("field-hide-label").check();
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await expect(editor).toHaveCount(0);
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "New entry" }).click();
  // Still named — that is how a screen reader, and this line, find it…
  const shelf = page.getByLabel(/^Shelf/);
  await expect(shelf).toBeVisible();
  // …but the name is not drawn: it takes up a pixel, clipped.
  const heading = page.locator('[id^="field-name-"]').filter({ hasText: "Shelf" });
  const box = await heading.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(1);
  // A neighbour's name is drawn as usual.
  const other = await page.locator('[id^="field-name-"]').filter({ hasText: "Item" }).boundingBox();
  expect(other!.width).toBeGreaterThan(10);

  await context.close();
});

test("a long form can be put in tabs, and Save opens the tab that is stopping it", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  await createField(api, workspaceId, appId, tableId, "text", "Name");
  await createField(api, workspaceId, appId, tableId, "text", "Street", { tab: "Address" });
  await createField(api, workspaceId, appId, tableId, "text", "City");
  await createField(api, workspaceId, appId, tableId, "text", "Account", {
    tab: "Payment",
    required: true,
  });

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}/t/${tableId}`);
  await page.getByRole("button", { name: "New entry" }).click();

  // What comes before the first tab stays put; the first tab is open.
  await expect(page.getByLabel(/^Name/)).toBeVisible();
  await expect(page.getByRole("tab", { name: "Address" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByLabel(/^Street/)).toBeVisible();
  await expect(page.getByLabel(/^Account/)).toBeHidden();

  // Typed into one tab, it is still there after looking at another.
  await page.getByLabel(/^Street/).fill("1 Quay Road");
  await page.getByRole("tab", { name: "Payment" }).click();
  await expect(page.getByLabel(/^Account/)).toBeVisible();
  await expect(page.getByLabel(/^Name/)).toBeVisible();
  await page.getByRole("tab", { name: "Address" }).click();
  await expect(page.getByLabel(/^Street/)).toHaveValue("1 Quay Road");

  // Account is required and on the closed tab. Save must not simply do
  // nothing: it opens the tab, and the tab says something is wrong on it.
  await page.getByLabel(/^Name/).fill("Harbour Stores");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("tab", { name: /Payment/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("form-tab-error")).toBeVisible();
  await expect(page.getByTestId("local-field-error")).toBeVisible();

  await page.getByLabel(/^Account/).fill("GB00 0000");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("cell", { name: "Harbour Stores" })).toBeVisible();

  await context.close();
});

/**
 * B106 — the tabs are there when a record is read, and the open one is in the
 * record's address. Read, a record's tabs used to be laid end to end; and the
 * form's open tab was nowhere but in the form, so a reload went back to the
 * first and a link could only ever be to the top of a record.
 */
test("a record is read in its tabs, and its address says which is open", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const street = await createField(api, workspaceId, appId, tableId, "text", "Street", {
    tab: "Address",
  });
  const account = await createField(api, workspaceId, appId, tableId, "text", "Account", {
    tab: "Payment & terms",
  });
  const created = await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: tableId,
      data: { [name.id]: "Harbour Stores", [street.id]: "1 Quay Road", [account.id]: "GB00 0000" },
    },
  });
  expect(created.status(), await created.text()).toBe(201);
  const { id } = (await created.json()) as { id: string };
  const record = `/w/${workspaceId}/a/${appId}/t/${tableId}/e/${id}`;

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(record);

  // Read: what comes before the first tab is always there, the first tab is
  // open, and the second is not on screen.
  await expect(page.getByText("Harbour Stores").first()).toBeVisible();
  await expect(page.getByRole("tab", { name: "Address" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("1 Quay Road")).toBeVisible();
  await expect(page.getByText("GB00 0000")).toBeHidden();
  // The first tab is where a record opens, so the address does not say so.
  await expect(page).not.toHaveURL(/[?&]tab=/);

  await page.getByRole("tab", { name: "Payment & terms" }).click();
  await expect(page.getByText("GB00 0000")).toBeVisible();
  await expect(page.getByText("1 Quay Road")).toBeHidden();
  await expect(page).toHaveURL(/[?&]tab=payment-terms$/);
  // Not a page of history per tab: Back leaves the record.
  expect(await page.evaluate(() => window.history.length)).toBeLessThanOrEqual(2);

  // The same tab, edited.
  await page.getByRole("button", { name: /^edit$/i }).click();
  await expect(page.getByRole("tab", { name: "Payment & terms" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByLabel(/^Account/)).toBeVisible();
  // Moving in the form moves the address too, and reading again stays there.
  await page.getByRole("tab", { name: "Address" }).click();
  await expect(page).not.toHaveURL(/[?&]tab=/);
  await page.getByRole("tab", { name: "Payment & terms" }).click();
  await page.getByTestId("autosave-done").click();
  await expect(page.getByRole("tab", { name: "Payment & terms" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByText("GB00 0000")).toBeVisible();

  // The address, opened cold, opens on the tab it names.
  const cold = await context.newPage();
  await cold.goto(`${record}?tab=payment-terms`);
  await expect(cold.getByRole("tab", { name: "Payment & terms" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(cold.getByText("GB00 0000")).toBeVisible();
  // One that names nothing opens the first, rather than nothing.
  await cold.goto(`${record}?tab=shipping`);
  await expect(cold.getByRole("tab", { name: "Address" })).toHaveAttribute("aria-selected", "true");
  await expect(cold.getByText("1 Quay Road")).toBeVisible();

  await context.close();
});

test("a record opened over its table has tabs and leaves the table's address alone", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const account = await createField(api, workspaceId, appId, tableId, "text", "Account", {
    tab: "Payment",
  });
  await createField(api, workspaceId, appId, tableId, "text", "Notes", { tab: "Notes" });
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name.id]: "Harbour Stores", [account.id]: "GB00 0000" } },
  });
  expect(created.status(), await created.text()).toBe(201);

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}/t/${tableId}`);
  await page.getByRole("button", { name: "View" }).first().click();
  const popup = page.getByRole("dialog");
  await expect(popup.getByRole("tab", { name: "Payment" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await popup.getByRole("tab", { name: "Notes" }).click();
  await expect(popup.getByRole("tab", { name: "Notes" })).toHaveAttribute("aria-selected", "true");
  // The address is the table's. A tab of a record shown over it is not part
  // of where the table is.
  await expect(page).not.toHaveURL(/[?&]tab=/);

  await context.close();
});
