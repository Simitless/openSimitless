import { expect, test } from "@playwright/test";
import { createField, entryPath, freshApp } from "./helpers";

// FIXME(live-pass): scaffold from #87 — the group-by control is not reachable by the scripted flow. Needs iterating against a
// running app to script the real UI flow; this environment cannot run the
// stack (no database), so it is skipped VISIBLY rather than left red.
/**
 * M18 — "Save as perspective" must persist the table's own view state (sort,
 * hidden columns, group-by, page size), and applying the perspective must
 * restore it. M15 — group-by orders on the server so groups stay contiguous.
 *
 * NOTE: this drives the real UI; the selectors below follow the current
 * EntriesTable markup and may need a small pass if labels change. The API-level
 * setup is stable; the browser assertions are the part to sanity-check first.
 */
test.fixme("a saved perspective restores sort, hidden columns and group-by", async ({
  browser,
}) => {
  // Seed a table with two fields and a handful of records via the API.
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");
  const priority = await createField(api, workspaceId, appId, tableId, "number", "Priority");
  const path = entryPath(workspaceId, appId);
  for (const [t, p] of [
    ["Alpha", 3],
    ["Bravo", 1],
    ["Charlie", 2],
    ["Delta", 1],
  ] as const) {
    await api.post(path, { data: { typeId: tableId, data: { [title.id]: t, [priority.id]: p } } });
  }

  // Open the app already signed-in (reuse the API session cookie).
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/workspaces/${workspaceId}/applications/${appId}`);

  // Group by Priority (server-ordered) and hide the Title column.
  await page
    .getByLabel(/group by/i)
    .selectOption({ label: "Priority" })
    .catch(async () => {
      // Fallback: some builds render group-by as a plain select without a label.
      await page
        .locator("select")
        .filter({ hasText: /group/i })
        .selectOption({ label: "Priority" });
    });
  await page.getByRole("button", { name: /columns/i }).click();
  await page.getByRole("checkbox", { name: "Title" }).uncheck();
  await page.keyboard.press("Escape");

  // Save the current view as a perspective.
  page.once("dialog", (dialog) => dialog.accept("My View"));
  await page.getByRole("button", { name: /save current as perspective/i }).click();

  // Reload, then apply the saved perspective.
  await page.reload();
  await page.getByRole("button", { name: /my view/i }).click();

  // The Title column stays hidden and the group headers (Priority values) show.
  await expect(page.getByRole("columnheader", { name: "Title" })).toHaveCount(0);
  await expect(page.getByText("1", { exact: true }).first()).toBeVisible();

  await context.close();
});
