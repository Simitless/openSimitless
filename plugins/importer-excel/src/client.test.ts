import { describe, expect, it } from "vitest";
import { utils, write } from "xlsx";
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
});
