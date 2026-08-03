import type { ImportedTable, ImporterPlugin } from "@simitless/plugin-sdk/client";
import { defineClientPlugin } from "@simitless/plugin-sdk/client";
import { read, utils } from "xlsx";

/**
 * Every cell is coerced to its displayed string — the same `string[][]`
 * shape `importer-csv` produces (`raw: false` asks SheetJS for the
 * formatted text, e.g. a date cell's own number format, rather than a raw
 * JS `Date`/serial number). Everything downstream of parsing — column
 * mapping, per-column converters, the AI mapping suggestion, the `/import`
 * call — already works on strings and is unchanged by which importer
 * produced them (M44 Phase 3).
 */
export async function parse(file: File): Promise<ImportedTable> {
  const buffer = await file.arrayBuffer();
  const workbook = read(buffer, { type: "array" });
  const sheetName = workbook.SheetNames[0];
  const sheet = sheetName ? workbook.Sheets[sheetName] : undefined;
  if (!sheet) return { header: [], rows: [] };

  const all = utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    raw: false,
    defval: "",
    blankrows: false,
  });
  const [header, ...rows] = all;
  const toStrings = (row: unknown[]) => row.map((cell) => (cell == null ? "" : String(cell)));
  return {
    header: header ? toStrings(header) : [],
    rows: rows.map(toStrings),
  };
}

const excel: ImporterPlugin = {
  kind: "excel",
  label: "Excel",
  accept: ".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  parse,
};

export default defineClientPlugin({
  name: "@simitless/importer-excel",
  importers: [excel],
});
