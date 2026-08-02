import { type Browser, expect, test } from "@playwright/test";
import { createField, dataOf, entryPath, freshApp } from "./helpers";

/**
 * M44 Phase 3: `ImporterPlugin`. `import-nested.spec.ts` posts already-parsed
 * rows straight to `/import`, bypassing the browser entirely — nothing
 * exercised the actual upload button, so a registry-wiring mistake (wrong
 * `kind`, a missing `clientRegistry.register(importerCsv)`) would have gone
 * unnoticed. This drives the real file input.
 */
async function openApp(browser: Browser, api: Parameters<typeof createField>[0], url: string) {
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(url);
  return { context, page };
}

test("uploads a CSV through the import button and inserts the rows", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const age = await createField(api, workspaceId, appId, tableId, "number", "Age");

  const { context, page } = await openApp(browser, api, `/w/${workspaceId}/a/${appId}`);

  // Landing on the app shows its main view, not a table's data — select the
  // (only) table first, same as a maker clicking the sidebar entry.
  await page.getByRole("button", { name: /^🗂/ }).first().click();

  await page.getByTitle("Import / export data").click();
  await page.getByRole("button", { name: "⬆ Import CSV" }).click();

  await page.setInputFiles('input[type="file"]', {
    name: "people.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Name,Age\nAlice,30\nBob,40\n"),
  });

  // Exact column-name pre-mapping means both fields are already selected —
  // proof the parsed header reached the mapping logic, not just the preview.
  const importButton = page.getByRole("button", { name: "Import 2 rows" });
  await expect(importButton).toBeVisible();
  await importButton.click();
  await expect(page.getByText("2 imported")).toBeVisible();

  const list = await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`);
  const rows = (await list.json()) as { data: Record<string, unknown> }[];
  const values = rows
    .map((row) => dataOf(row))
    .sort((a, b) => String(a[name.id]).localeCompare(String(b[name.id])));
  expect(values).toEqual([
    { [name.id]: "Alice", [age.id]: 30 },
    { [name.id]: "Bob", [age.id]: 40 },
  ]);

  await context.close();
});
