import { expect, test } from "@playwright/test";
import { createField, entryPath, freshApp, openTable } from "./helpers";

/**
 * B15 — `displc`, the record display **colour**: the sibling of the record
 * label (`displ` → `config.displayFields`, already shipped).
 *
 * Legacy stored the resolved colour on every record and recomputed it on
 * write, which left it a propagation problem it never solved — the
 * commented-out block in `updateDisplayColor` is the author trying to cascade
 * the recompute to parent and linked types and giving up. This resolves at
 * read time instead, so nothing can go stale because nothing is stored. The
 * test for that is the last one here.
 */

/** A table whose records carry a colour, shown as a folder wall. */
async function colouredFolder(displayColorField: boolean) {
  const app = await freshApp();
  const { api, workspaceId, appId, tableId } = app;
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const tint = await createField(api, workspaceId, appId, tableId, "color", "Tint");
  // A file field so the folder view has something to render tiles for.
  await createField(api, workspaceId, appId, tableId, "image", "Picture");

  if (displayColorField) {
    const patched = await api.patch(
      `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}`,
      { data: { config: { displayColorField: tint.id } } },
    );
    expect(patched.ok(), await patched.text()).toBeTruthy();
  }

  const perspective = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives`,
    { data: { typeId: tableId, name: "Files", viewKind: "folder", config: {} } },
  );
  const { id: perspectiveId } = (await perspective.json()) as { id: string };

  return { ...app, name, tint, perspectiveId };
}

test("a record's colour tints its tile, and an uncoloured record is left alone", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId, name, tint, perspectiveId } =
    await colouredFolder(true);

  for (const [label, colour] of [
    ["Urgent", "#ff0000"],
    ["Plain", null],
  ] as const) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: {
        typeId: tableId,
        data: { [name.id]: label, ...(colour ? { [tint.id]: colour } : {}) },
      },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
  }

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await openTable(page, workspaceId, appId, perspectiveId);

  const wall = page.getByTestId("folder-wall");
  await expect(wall).toBeVisible();

  // The coloured record's tile carries the colour on its border.
  const urgent = wall.getByTestId("folder-tile").filter({ hasText: "Urgent" });
  await expect(urgent).toHaveCSS("border-color", "rgb(255, 0, 0)");

  // The uncoloured one keeps the default border rather than inheriting its
  // neighbour's — the assertion above would pass either way without this.
  const plain = wall.getByTestId("folder-tile").filter({ hasText: "Plain" });
  await expect(plain).not.toHaveCSS("border-color", "rgb(255, 0, 0)");

  await context.close();
});

test("no colour is shown until the table names a colour field", async ({ browser }) => {
  // Same data, no `displayColorField`: a colour sitting in a field is not a
  // display colour until somebody says it is.
  const { api, workspaceId, appId, tableId, name, tint, perspectiveId } =
    await colouredFolder(false);
  await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name.id]: "Urgent", [tint.id]: "#ff0000" } },
  });

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await openTable(page, workspaceId, appId, perspectiveId);

  const urgent = page.getByTestId("folder-tile").filter({ hasText: "Urgent" });
  await expect(urgent).not.toHaveCSS("border-color", "rgb(255, 0, 0)");

  await context.close();
});

test("changing the field's value changes the colour, with nothing to recompute", async ({
  browser,
}) => {
  // The read-time claim. Legacy denormalised this onto the record and needed a
  // recompute-and-propagate pass on every write; here the next render simply
  // reads the field again.
  const { api, workspaceId, appId, tableId, name, tint, perspectiveId } =
    await colouredFolder(true);
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name.id]: "Shifting", [tint.id]: "#ff0000" } },
  });
  const { id: entryId } = (await created.json()) as { id: string };

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await openTable(page, workspaceId, appId, perspectiveId);

  const tile = page.getByTestId("folder-tile").filter({ hasText: "Shifting" });
  await expect(tile).toHaveCSS("border-color", "rgb(255, 0, 0)");

  const patched = await api.patch(`${entryPath(workspaceId, appId)}/${entryId}?typeId=${tableId}`, {
    data: { data: { [tint.id]: "#0000ff" } },
  });
  expect(patched.ok(), await patched.text()).toBeTruthy();

  await page.reload();
  await openTable(page, workspaceId, appId, perspectiveId);
  await expect(page.getByTestId("folder-tile").filter({ hasText: "Shifting" })).toHaveCSS(
    "border-color",
    "rgb(0, 0, 255)",
  );

  await context.close();
});

/**
 * B15 `displc`, second half — the colour comes from a **status**, not from a
 * colour field somebody maintains by hand.
 *
 * A dedicated colour field is the honest primitive but nobody keeps one up to
 * date; what people actually colour records by is where the record is in a
 * process. Legacy put a colour picker beside each option for exactly this, and
 * the resolution path is the same one — the type still just names a field.
 */
test("a select's option colour tints the record, and an uncoloured option does not", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const status = await createField(
    api,
    workspaceId,
    appId,
    tableId,
    "dropdownselect",
    "Status",
    // "Todo" is deliberately left out of the palette: a partly-filled palette
    // is the normal case, and an uncoloured option must not borrow a colour.
    { options: ["Todo", "Blocked"], optionColors: { Blocked: "#ff0000" } },
  );
  await createField(api, workspaceId, appId, tableId, "image", "Picture");

  const patched = await api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}`,
    { data: { config: { displayColorField: status.id } } },
  );
  expect(patched.ok(), await patched.text()).toBeTruthy();

  const perspective = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives`,
    { data: { typeId: tableId, name: "Files", viewKind: "folder", config: {} } },
  );
  const { id: perspectiveId } = (await perspective.json()) as { id: string };

  for (const [label, value] of [
    ["Stuck", "Blocked"],
    ["Fine", "Todo"],
  ] as const) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [name.id]: label, [status.id]: value } },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
  }

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await openTable(page, workspaceId, appId, perspectiveId);

  const wall = page.getByTestId("folder-wall");
  await expect(wall).toBeVisible();
  await expect(wall.getByTestId("folder-tile").filter({ hasText: "Stuck" })).toHaveCSS(
    "border-color",
    "rgb(255, 0, 0)",
  );
  await expect(wall.getByTestId("folder-tile").filter({ hasText: "Fine" })).not.toHaveCSS(
    "border-color",
    "rgb(255, 0, 0)",
  );

  await context.close();
});

test("the coloured option is drawn as a tinted chip in the table", async ({ browser }) => {
  // The colour is the option's, wherever the option is shown — not only where
  // a view asked for a record tint.
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const status = await createField(api, workspaceId, appId, tableId, "buttonselect", "Status", {
    options: ["Todo", "Blocked"],
    optionColors: { Blocked: "#ff0000" },
  });
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name.id]: "Stuck", [status.id]: "Blocked" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await openTable(page, workspaceId, appId);

  await expect(
    page.getByRole("row", { name: /Stuck/ }).getByText("Blocked", { exact: true }),
  ).toHaveCSS("background-color", "rgb(255, 0, 0)");

  await context.close();
});
