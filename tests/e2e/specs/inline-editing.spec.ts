import { expect, test } from "@playwright/test";
import { createField, entryPath, freshApp } from "./helpers";

/**
 * B15 inline editing, two modes on the same table surface:
 * - inline CELL editing (legacy `inlineedit`, per-field opt-in): click a
 *   cell, edit in place, Enter commits, Escape cancels;
 * - the accordion inline FORM: the record's full form unfolding between
 *   rows — every field, in context, without a popup or navigation.
 */
test("an inlineedit cell commits on Enter and cancels on Escape", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title", {
    inlineedit: true,
  });
  const note = await createField(api, workspaceId, appId, tableId, "text", "Note");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [title.id]: "Before", [note.id]: "plain" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}`);
  await page.getByRole("button", { name: /got it/i }).click();
  await page.getByRole("button", { name: /^🗂/ }).first().click();
  await expect(page.getByText("Before")).toBeVisible();

  // Only the opted-in field's cell is click-to-edit.
  const row = page.getByRole("row", { name: /Before/ });
  await expect(row.getByTitle("Click to edit in place")).toHaveCount(1);

  // Enter commits. The editor is located at PAGE level: filling it changes
  // the row's accessible name, so a row-scoped locator keyed on the old
  // text would no longer resolve when the next action re-evaluates it
  // (CI caught exactly that timeout).
  await row.getByTitle("Click to edit in place").click();
  await page.locator("input:focus").fill("After");
  await page.keyboard.press("Enter");
  await expect(page.getByText("After")).toBeVisible();
  await expect(page.getByText("Before")).toHaveCount(0);

  // Escape cancels — the draft never reaches the server.
  const rowAfter = page.getByRole("row", { name: /After/ });
  await rowAfter.getByTitle("Click to edit in place").click();
  await page.locator("input:focus").fill("Discarded");
  await page.keyboard.press("Escape");
  await expect(page.getByText("After")).toBeVisible();
  await expect(page.getByText("Discarded")).toHaveCount(0);
  await page.reload();
  await page.getByRole("button", { name: /^🗂/ }).first().click();
  await expect(page.getByText("After")).toBeVisible();

  await context.close();
});

test("the accordion form edits the full record between rows", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [title.id]: "Row one" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}`);
  await page.getByRole("button", { name: /got it/i }).click();
  await page.getByRole("button", { name: /^🗂/ }).first().click();
  await expect(page.getByText("Row one")).toBeVisible();

  // Unfold, edit through the full form, save — accordion closes, row updates.
  await page.getByRole("button", { name: /Form/ }).click();
  await expect(page.getByRole("button", { name: "Save" })).toBeVisible();
  await page.getByLabel("Title").fill("Row one, expanded");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Row one, expanded")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save" })).toHaveCount(0);

  // The toggle also just closes it.
  await page.getByRole("button", { name: /Form/ }).click();
  await expect(page.getByRole("button", { name: "Save" })).toBeVisible();
  await page.getByRole("button", { name: /Form/ }).click();
  await expect(page.getByRole("button", { name: "Save" })).toHaveCount(0);

  await context.close();
});
