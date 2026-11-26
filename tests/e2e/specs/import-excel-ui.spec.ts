import { expect, test } from "./fixtures";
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

  await page.getByRole("link", { name: /^🗂/ }).first().click();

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

test("a day-first spreadsheet's dates arrive as the dates they hold, and an unreadable one is named (#392)", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const when = await createField(api, workspaceId, appId, tableId, "datetime", "When");
  const day = await createField(api, workspaceId, appId, tableId, "date", "Day");

  // Excel keeps a date as a number of days and shows it through the cell's
  // format. A day-first sheet shows 1 March 2026 as 01/03/2026, and the
  // importer used to pass that text on to be read month first: 3 January.
  const MARCH_FIRST = 46082;
  const sheet = utils.aoa_to_sheet([
    ["Name", "When", "Day"],
    ["Kickoff", MARCH_FIRST + (14 * 60 + 30) / (24 * 60), MARCH_FIRST],
    ["Review", MARCH_FIRST + 9 / 24, MARCH_FIRST + 1],
    ["Someday", "once the snow melts", MARCH_FIRST + 2],
  ]);
  for (const row of [2, 3]) sheet[`B${row}`].z = "dd/mm/yyyy hh:mm";
  for (const row of [2, 3, 4]) sheet[`C${row}`].z = "dd/mm/yyyy";
  const workbook = utils.book_new();
  utils.book_append_sheet(workbook, sheet, "Sheet1");

  // The importer's clock: a sheet's 14:30 is Vancouver's 14:30 (B116).
  const context = await browser.newContext({
    storageState: await api.storageState(),
    timezoneId: "America/Vancouver",
  });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}`);
  await page.getByRole("link", { name: /^🗂/ }).first().click();
  await page.getByTitle("Import / export data").click();
  await page.getByRole("button", { name: "⬆ Import Excel" }).click();
  await page.setInputFiles('input[type="file"]', {
    name: "schedule.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: write(workbook, { type: "buffer", bookType: "xlsx" }) as Buffer,
  });

  await page.getByRole("button", { name: "Import 3 rows" }).click();
  await expect(page.getByText("2 imported")).toBeVisible();
  await expect(page.getByText(", 1 failed")).toBeVisible();
  // Named, not dropped: it used to make the record without its date.
  await expect(
    page.getByText('row 3: "When": could not read "once the snow melts" as Date & time'),
  ).toBeVisible();

  const list = await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`);
  const rows = ((await list.json()) as { data: Record<string, unknown> }[]).map((row) =>
    dataOf(row),
  );
  const byName = new Map(rows.map((row) => [row[name.id], row]));
  expect(byName.size).toBe(2);
  // 14:30 and 09:00 on 1 March in Vancouver (PST, UTC-8).
  expect(byName.get("Kickoff")?.[when.id]).toBe("2026-03-01T22:30:00.000Z");
  expect(byName.get("Kickoff")?.[day.id]).toBe("2026-03-01");
  expect(byName.get("Review")?.[when.id]).toBe("2026-03-01T17:00:00.000Z");
  expect(byName.get("Review")?.[day.id]).toBe("2026-03-02");

  await context.close();
});
