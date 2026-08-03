import { expect, test } from "@playwright/test";
import { utils, write } from "xlsx";
import { createField, dataOf, entryPath, freshApp } from "./helpers";

/**
 * The Excel counterpart of import-csv-ui.spec.ts (M44 Phase 3's second
 * `ImporterPlugin`, import-from-competitors backlog) — drives the real file
 * input with a real `.xlsx` buffer so a registry-wiring mistake (wrong
 * `kind`, a missing `clientRegistry.register(importerExcel)`) would fail
 * here, not just in `client.test.ts`'s parser-only coverage.
 */
function xlsxBuffer(rows: (string | number)[][]): Buffer {
  const sheet = utils.aoa_to_sheet(rows);
  const workbook = utils.book_new();
  utils.book_append_sheet(workbook, sheet, "Sheet1");
  return write(workbook, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

test("uploads an Excel file through the import button and inserts the rows", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const age = await createField(api, workspaceId, appId, tableId, "number", "Age");

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}`);

  await page.getByRole("button", { name: /^🗂/ }).first().click();

  await page.getByTitle("Import / export data").click();
  await page.getByRole("button", { name: "⬆ Import Excel" }).click();

  await page.setInputFiles('input[type="file"]', {
    name: "people.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: xlsxBuffer([
      ["Name", "Age"],
      ["Alice", 30],
      ["Bob", 40],
    ]),
  });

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
