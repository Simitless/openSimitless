import { expect, type APIRequestContext, type Browser, type Page, test } from "@playwright/test";
import { createField, entryPath, freshApp } from "./helpers";

/**
 * The field editor's index controls (M61 §5).
 *
 * §5 asks for two things a maker can see: a way to say "keep this field
 * indexed", and a visible state — including "indexing…" while a build runs.
 * The server side of both shipped with the indexes themselves; this is the
 * half a maker touches.
 *
 * What makes the state worth asserting through the UI rather than the API is
 * that it is *read from Postgres*, not stored. The readout below reaching
 * "indexed" is the browser observing a `CREATE INDEX CONCURRENTLY` that a tick
 * in this panel started.
 */

/** Sign in as the app's owner and open its schema drawer. */
async function openSchema(browser: Browser, api: APIRequestContext, url: string) {
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(url);
  // The sidebar entry, which is enabled as soon as the app has any data type —
  // the toolbar's 🛠 needs one selected first.
  await page.getByRole("button", { name: /schema/i }).click();
  return { context, page };
}

/** The editor panel for one field, scoped so its Save is not the page's. */
const editor = (page: Page) => page.getByTestId("field-editor");

/**
 * Save the open field editor and wait for it to close.
 *
 * The wait is not politeness. Saving closes the editor from the mutation's
 * onSuccess, so re-opening it before that lands gets it closed again a moment
 * later — a race that reads as "the panel never rendered".
 */
async function save(page: Page): Promise<void> {
  await editor(page)
    .getByRole("button", { name: /^save$/i })
    .click();
  await expect(editor(page)).toHaveCount(0);
}

test("ticking “indexed” builds the index and the field editor says so", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  await createField(api, workspaceId, appId, tableId, "text", "Title");

  const { context, page } = await openSchema(browser, api, `/w/${workspaceId}/a/${appId}`);
  const chip = page.getByRole("button", { name: /title\s*\(text\)/i });
  await chip.click();

  // Nothing has been filtered or ticked, so there is no state to report yet:
  // the readout is deliberately silent rather than announcing "not built".
  await expect(page.getByTestId("field-index-state")).toHaveCount(0);

  await page.getByTestId("field-indexed").check();
  await save(page);

  // The chip carries the marker, so a maker can see which fields are indexed
  // without opening each one. This is also the wait for the build: the state
  // comes from the catalog, so it turns up only once Postgres has finished.
  await expect(chip).toContainText("⚡", { timeout: 20_000 });

  // Re-open to read the state next to the tick that asked for it.
  await chip.click();
  await expect(page.getByTestId("field-index-state")).toHaveText("indexed");

  await context.close();
});

test("a field indexed on demand shows as indexed without anyone ticking the box", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  // No `indexed` in the config — this index exists because somebody filtered.
  const status = await createField(api, workspaceId, appId, tableId, "text", "Status");
  const filters = JSON.stringify([{ fieldId: status.id, op: "eq", value: "open" }]);
  const listed = await api.get(
    `${entryPath(workspaceId, appId)}?typeId=${tableId}&filters=${encodeURIComponent(filters)}`,
  );
  expect(listed.ok(), await listed.text()).toBeTruthy();

  const { context, page } = await openSchema(browser, api, `/w/${workspaceId}/a/${appId}`);
  const chip = page.getByRole("button", { name: /status\s*\(text\)/i });
  await expect(chip).toContainText("⚡", { timeout: 20_000 });

  // The distinction §10 Q1 creates: the box is UNticked and the field is
  // indexed anyway. Showing the state separately from the request is what stops
  // a maker asking for something they already have.
  await chip.click();
  await expect(page.getByTestId("field-indexed")).not.toBeChecked();
  await expect(page.getByTestId("field-index-state")).toHaveText("indexed");

  await context.close();
});

test("unticking “indexed” drops the index, and the readout never calls a drop a failure", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  await createField(api, workspaceId, appId, tableId, "text", "Label", { indexed: true });

  const { context, page } = await openSchema(browser, api, `/w/${workspaceId}/a/${appId}`);
  const chip = page.getByRole("button", { name: /label\s*\(text\)/i });
  await expect(chip).toContainText("⚡", { timeout: 20_000 });

  // Turning the toggle off drops the indexes (routes/types.ts: "turning it on
  // builds, turning it off drops"), through DROP INDEX CONCURRENTLY.
  await chip.click();
  await page.getByTestId("field-indexed").uncheck();
  await save(page);
  await chip.click();
  await expect(page.getByTestId("field-indexed")).not.toBeChecked();

  // A concurrent drop clears `indisvalid` first and then waits for every open
  // snapshot, so for the length of that wait the index is present-and-invalid.
  // An earlier reading of the catalog showed the maker a red "index failed"
  // for that whole window, on a completely successful drop. Now the marker
  // simply goes away — and `field-indexes.spec.ts` pins the states the API is
  // allowed to report while it happens.
  await expect(chip).not.toContainText("⚡", { timeout: 20_000 });
  await expect(page.getByTestId("field-index-state")).toHaveCount(0);

  page.once("dialog", (dialog) => dialog.accept());
  await editor(page)
    .getByRole("button", { name: /^delete$/i })
    .click();
  await expect(chip).toHaveCount(0);

  await context.close();
});
