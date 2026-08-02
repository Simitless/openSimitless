import { describe, expect, it } from "vitest";
import importerCsv from "./client";

/**
 * First unit tests this parsing logic has ever had — it used to live inline
 * inside `ImportPanel.tsx`'s `Papa.parse` call, untestable without a full
 * component render. Extracting it into `@simitless/importer-csv` (M44 Phase
 * 3's `ImporterPlugin`) is what makes it testable at all.
 */
const csv = importerCsv.importers![0]!;

function fileOf(content: string): File {
  return new File([content], "test.csv", { type: "text/csv" });
}

describe("@simitless/importer-csv", () => {
  it("declares itself", () => {
    expect(csv.kind).toBe("csv");
    expect(csv.accept).toBe(".csv,text/csv");
  });

  it("splits the first row as the header and the rest as rows", async () => {
    const table = await csv.parse(fileOf("Name,Age\nAlice,30\nBob,40"));
    expect(table.header).toEqual(["Name", "Age"]);
    expect(table.rows).toEqual([
      ["Alice", "30"],
      ["Bob", "40"],
    ]);
  });

  it("skips blank lines", async () => {
    const table = await csv.parse(fileOf("Name,Age\n\nAlice,30\n\n\nBob,40\n"));
    expect(table.rows).toEqual([
      ["Alice", "30"],
      ["Bob", "40"],
    ]);
  });

  it("honours CSV quoting, including an embedded comma and a quote", async () => {
    const table = await csv.parse(fileOf('Name,Note\n"Doe, Jane","She said ""hi"""'));
    expect(table.rows).toEqual([["Doe, Jane", 'She said "hi"']]);
  });

  it("returns an empty table for an empty file, rather than throwing", async () => {
    const table = await csv.parse(fileOf(""));
    expect(table.header).toEqual([]);
    expect(table.rows).toEqual([]);
  });

  it("returns a header with zero data rows for a header-only file", async () => {
    const table = await csv.parse(fileOf("Name,Age"));
    expect(table.header).toEqual(["Name", "Age"]);
    expect(table.rows).toEqual([]);
  });
});
