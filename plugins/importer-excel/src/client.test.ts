import { describe, expect, it } from "vitest";
import { type CellObject, utils, type WorkSheet, write } from "xlsx";
import importerExcel, { parse } from "./client";

const excel = importerExcel.importers![0]!;

function fileOf(rows: (string | number)[][]): File {
  const sheet = utils.aoa_to_sheet(rows);
  const workbook = utils.book_new();
  utils.book_append_sheet(workbook, sheet, "Sheet1");
  const buffer = write(workbook, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  return new File([buffer], "test.xlsx", {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

describe("@simitless/importer-excel", () => {
  it("declares itself", () => {
    expect(excel.kind).toBe("excel");
    expect(excel.accept).toContain(".xlsx");
  });

  it("splits the first row as the header and the rest as rows, coercing cells to strings", async () => {
    const table = await parse(
      fileOf([
        ["Name", "Age"],
        ["Alice", 30],
        ["Bob", 40],
      ]),
    );
    expect(table.header).toEqual(["Name", "Age"]);
    expect(table.rows).toEqual([
      ["Alice", "30"],
      ["Bob", "40"],
    ]);
  });

  it("skips fully blank rows", async () => {
    const table = await parse(fileOf([["Name"], ["Alice"], [], ["Bob"]]));
    expect(table.rows).toEqual([["Alice"], ["Bob"]]);
  });

  it("returns an empty table for an empty sheet, rather than throwing", async () => {
    const table = await parse(fileOf([]));
    expect(table.header).toEqual([]);
    expect(table.rows).toEqual([]);
  });

  it("returns a header with zero data rows for a header-only sheet", async () => {
    const table = await parse(fileOf([["Name", "Age"]]));
    expect(table.header).toEqual(["Name", "Age"]);
    expect(table.rows).toEqual([]);
  });

  /**
   * #392 — a date cell is read from the number it holds, not the text the
   * sheet displays. The importer used to take each cell's formatted text, and
   * for a date that is whatever the cell's format says: `01/03/2026 14:30`
   * for a day-first sheet, which every reader after this point took to be
   * 3 January. The serial number has no order and no zone to get wrong.
   */
  describe("dates (#392)", () => {
    /** 1 March 2026, 14:30, as Excel stores it: days since 1899-12-30. */
    const MARCH_FIRST_1430 = 46082 + (14 * 60 + 30) / (24 * 60);

    function sheetFile(cells: Record<string, CellObject>, date1904 = false): File {
      const sheet: WorkSheet = { "!ref": "A1:A2", A1: { t: "s", v: "When" }, ...cells };
      const workbook = utils.book_new();
      utils.book_append_sheet(workbook, sheet, "Sheet1");
      if (date1904) workbook.Workbook = { WBProps: { date1904: true } };
      const buffer = write(workbook, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
      return new File([buffer], "dates.xlsx");
    }

    const first = async (cell: CellObject, date1904 = false) =>
      (await parse(sheetFile({ A2: cell }, date1904))).rows[0]?.[0];

    it("reads a day-first date & time as the moment it holds", async () => {
      expect(await first({ t: "n", v: MARCH_FIRST_1430, z: "dd/mm/yyyy hh:mm" })).toBe(
        "2026-03-01T14:30",
      );
    });

    it("reads Excel's default date format as a calendar date", async () => {
      expect(await first({ t: "n", v: 46082, z: "m/d/yy" })).toBe("2026-03-01");
      expect(await first({ t: "n", v: 46082, z: "dd.mm.yyyy" })).toBe("2026-03-01");
    });

    it("keeps a time of day the format shows, even at midnight", async () => {
      expect(await first({ t: "n", v: 46082, z: "yyyy-mm-dd hh:mm" })).toBe("2026-03-01T00:00");
      expect(await first({ t: "n", v: MARCH_FIRST_1430, z: "d mmm yyyy h:mm:ss" })).toBe(
        "2026-03-01T14:30:00",
      );
    });

    it("reads a time-only cell as a time of day", async () => {
      expect(await first({ t: "n", v: (14 * 60 + 30) / (24 * 60), z: "h:mm" })).toBe("14:30");
    });

    it("reads a workbook on the 1904 date system", async () => {
      // The same day is 1,462 days fewer from 1904's epoch.
      expect(await first({ t: "n", v: 46082 - 1462, z: "dd/mm/yyyy" }, true)).toBe("2026-03-01");
    });

    it("leaves a number that is not a date as the sheet shows it", async () => {
      expect(await first({ t: "n", v: 1234.5, z: "#,##0.00" })).toBe("1,234.50");
    });
  });
});
