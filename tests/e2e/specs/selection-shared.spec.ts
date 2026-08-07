import { expect, type Page, test } from "@playwright/test";
import { createField, createTable, entryPath, freshApp, openTable } from "./helpers";

/**
 * Pick a display type from the toolbar's "Display as" menu.
 *
 * Anchored to the end of the accessible name, which is "<glyph> <name>". A
 * bare "Cards" is a substring of "Mini cards" and "Small cards" — three
 * matches, and Playwright refuses ambiguity rather than guessing.
 */
async function switchView(page: Page, name: string): Promise<void> {
  await page.getByTitle("Display as").click();
  await page
    .getByTestId("view-picker")
    .getByRole("button", { name: new RegExp(`\\s${name}$`) })
    .click();
}

/**
 * B18 — the selection belongs to the records, not to whichever view is
 * drawing them.
 *
 * It used to live inside `EntriesTable`: ticking rows and switching to a
 * gallery lost them, and the Stats panel — which renders one level up — could
 * not see them at all, so "what do these four add up to?" had no answer. This
 * walks both consequences of lifting it: ticks survive a view switch in either
 * direction, and statistics describe the ticked rows.
 */
test("ticks survive a view switch, and statistics describe them", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");
  const amount = await createField(api, workspaceId, appId, tableId, "number", "Amount");

  for (const [name, value] of [
    ["Alpha", 10],
    ["Beta", 20],
    ["Gamma", 300],
  ] as const) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [title.id]: name, [amount.id]: value } },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
  }

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await openTable(page, workspaceId, appId);
  await expect(page.getByText("Alpha")).toBeVisible();

  // Nothing ticked: the panel describes every loaded record (10 + 20 + 300).
  await page.getByTitle("Statistics panels").click();
  const stats = page.getByTestId("stats-panel");
  await expect(stats).toContainText("Σ 330 · avg 110");
  await expect(page.getByText(/Describing the .* selected/)).toHaveCount(0);

  // Tick Alpha and Beta: it now answers for those two, not for all three.
  await page.getByRole("row", { name: /Alpha/ }).getByRole("checkbox").check();
  await page.getByRole("row", { name: /Beta/ }).getByRole("checkbox").check();
  await expect(page.getByText("Describing the 2 selected records.")).toBeVisible();
  await expect(stats).toContainText("Σ 30 · avg 15");

  // Switch to Cards. Same records, different drawing — the ticks stay.
  await switchView(page, "Cards");
  const card = (name: string) => page.getByTestId("entry-card").filter({ hasText: name });
  await expect(page.getByTestId("entry-card")).toHaveCount(3);
  await expect(card("Alpha").getByRole("checkbox")).toBeChecked();
  await expect(card("Beta").getByRole("checkbox")).toBeChecked();
  await expect(card("Gamma").getByRole("checkbox")).not.toBeChecked();
  await expect(page.getByText("Describing the 2 selected records.")).toBeVisible();
  // Actionable here too — a tick with no bulk bar would be a dead end. The
  // table's own filter-to-selection is absent: a gallery cannot narrow itself
  // to an id list, so it does not offer to. Exact, because the stats line
  // above ("Describing the 2 selected records.") contains this text too.
  await expect(page.getByText("2 selected", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Show only selected" })).toHaveCount(0);

  // Ticking in the card view feeds the same set: 10 + 20 + 300 again.
  await card("Gamma").getByRole("checkbox").check();
  await expect(page.getByText("Describing the 3 selected records.")).toBeVisible();
  await expect(stats).toContainText("Σ 330 · avg 110");

  // And back: the table sees the tick the gallery made, and gets its own
  // table-only action back with it.
  await switchView(page, "Table");
  await expect(page.getByRole("row", { name: /Gamma/ }).getByRole("checkbox")).toBeChecked();
  await expect(page.getByText("3 selected", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Show only selected" })).toBeVisible();

  // "Describe all" drops the selection rather than only the scoping — one
  // selection, one meaning — so the bulk bar goes with it.
  await page.getByRole("button", { name: "Describe all" }).click();
  await expect(page.getByText("3 selected", { exact: true })).toHaveCount(0);
  await expect(stats).toContainText("Σ 330 · avg 110");

  await context.close();
});

/**
 * The lift moved the state up into a component `AppPage` *reuses* across
 * tables rather than remounting. Bulk actions fire against bare ids, so ticks
 * carried over from the previous table would still resolve — against records
 * that are no longer on screen.
 */
test("switching to another table clears the selection", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");
  const second = await createTable(api, workspaceId, appId, "Second Table");
  await createField(api, workspaceId, appId, second.id, "text", "Name");

  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [title.id]: "Alpha" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await openTable(page, workspaceId, appId);

  await page.getByRole("row", { name: /Alpha/ }).getByRole("checkbox").check();
  await expect(page.getByText("1 selected", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: /Second Table/ }).click();
  // Wait on the records changing rather than on a field name — "Name" also
  // labels the add-field form, and this is the sharper signal anyway: the rows
  // the selection referred to have left the screen.
  await expect(page.getByText("Alpha")).toHaveCount(0);
  await expect(page.getByText("1 selected", { exact: true })).toHaveCount(0);

  await context.close();
});
