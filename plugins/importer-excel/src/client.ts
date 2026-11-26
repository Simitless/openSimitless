import type { ImportedTable, ImporterPlugin } from "@simitless/plugin-sdk/client";
import { defineClientPlugin } from "@simitless/plugin-sdk/client";
import { type CellObject, read, SSF, utils, type WorkSheet } from "xlsx";

/**
 * Every cell becomes a string — the same `string[][]` shape `importer-csv`
 * produces — so everything downstream of parsing (column mapping, per-column
 * converters, the AI mapping suggestion, the `/import` call) works on strings
 * whichever importer produced them (M44 Phase 3).
 *
 * A cell's string is the text the sheet displays, with one exception: a date
 * (#392).
 */
export async function parse(file: File): Promise<ImportedTable> {
  const buffer = await file.arrayBuffer();
  // `cellNF` keeps each cell's number format, which is how a date is told
  // from a number: Excel stores both as a number.
  const workbook = read(buffer, { type: "array", cellNF: true });
  const sheetName = workbook.SheetNames[0];
  const sheet = sheetName ? workbook.Sheets[sheetName] : undefined;
  if (!sheet?.["!ref"]) return { header: [], rows: [] };
  const date1904 = Boolean(workbook.Workbook?.WBProps?.date1904);

  const rows = cellsOf(sheet).map((row) => row.map((cell) => textOf(cell, date1904)));
  // Fully blank rows are skipped, as `sheet_to_json`'s `blankrows: false`
  // skipped them here before.
  const [header, ...body] = rows.filter((row) => row.some((text) => text !== ""));
  return { header: header ?? [], rows: body };
}

/** The sheet's cells, row by row across its used range, holes as undefined. */
function cellsOf(sheet: WorkSheet): (CellObject | undefined)[][] {
  const range = utils.decode_range(sheet["!ref"]!);
  const rows: (CellObject | undefined)[][] = [];
  for (let r = range.s.r; r <= range.e.r; r++) {
    const row: (CellObject | undefined)[] = [];
    for (let c = range.s.c; c <= range.e.c; c++) row.push(sheet[utils.encode_cell({ r, c })]);
    rows.push(row);
  }
  return rows;
}

/**
 * One cell as text. A date cell is written as an ISO wall clock; anything
 * else as the sheet displays it.
 *
 * Why not the displayed text for a date, as for everything else: it is in
 * whatever order the cell's format says. `01/03/2026 14:30` on a day-first
 * sheet, `3/1/26` in Excel's default; and every reader after this point
 * guessed month first, so the day-first sheet came in as 3 January. The
 * number Excel stores has no order and no zone. `SSF.parse_date_code` turns it
 * into calendar parts, and the time zone it is read in is decided by the
 * server like any other wall clock (B116).
 */
function textOf(cell: CellObject | undefined, date1904: boolean): string {
  if (!cell) return "";
  if (cell.t === "n" && typeof cell.v === "number" && cell.z && SSF.is_date(cell.z))
    return isoWallClock(cell.v, String(cell.z), date1904);
  if (cell.w !== undefined) return cell.w;
  return cell.v == null ? "" : String(cell.v);
}

/**
 * A date serial as `YYYY-MM-DD`, `YYYY-MM-DDTHH:MM[:SS]` or `HH:MM[:SS]`.
 *
 * What the format shows decides which: a date format gives a date even when
 * the number carries a fraction of a day nobody sees, and a format with hours
 * gives a time even at midnight. Seconds appear when the format shows them.
 */
function isoWallClock(serial: number, format: string, date1904: boolean): string {
  const parts = SSF.parse_date_code(serial, { date1904 });
  // Quoted text and [bracketed] colours or locales say nothing about fields.
  const shown = format.replace(/"[^"]*"|\[[^\]]*\]/g, "").toLowerCase();
  const hasDate = /[dy]/.test(shown);
  const hasTime = /h/.test(shown);
  const hasSeconds = /s/.test(shown);
  const pad = (value: number) => String(value).padStart(2, "0");
  const day = `${String(parts.y).padStart(4, "0")}-${pad(parts.m)}-${pad(parts.d)}`;
  const time = `${pad(parts.H)}:${pad(parts.M)}${hasSeconds ? `:${pad(parts.S)}` : ""}`;
  if (hasTime && !hasDate) return time;
  return hasTime ? `${day}T${time}` : day;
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
