import { describe, expect, it } from "vitest";
import type { ExportTableInput, ToTextResolver } from "@simitless/plugin-sdk";
import exporters from "./index";

const toText: ToTextResolver = (_field, value) => String(value);
const csv = exporters.exporters!.find((exporter) => exporter.kind === "csv")!;
const json = exporters.exporters!.find((exporter) => exporter.kind === "json")!;

const table: ExportTableInput = {
  tableName: "People",
  fields: [
    { id: "f1", kind: "text", name: "Name", config: {} },
    { id: "f2", kind: "number", name: "Age, yrs", config: {} },
  ],
  rows: [{ data: { f1: "Ada", f2: 36 } }, { data: { f1: 'Grace "G" Hopper', f2: 85 } }],
  toText,
};

describe("csv exporter", () => {
  it("escapes commas and quotes, blanks missing values", () => {
    const result = csv.exportTable(table) as { content: string; extension: string };
    expect(result.extension).toBe("csv");
    expect(result.content).toBe('Name,"Age, yrs"\r\nAda,36\r\n"Grace ""G"" Hopper",85');
  });
});

describe("json exporter", () => {
  it("keys rows by field name as plain text", () => {
    const result = json.exportTable(table) as { content: string; extension: string };
    expect(JSON.parse(result.content)).toEqual([
      { Name: "Ada", "Age, yrs": "36" },
      { Name: 'Grace "G" Hopper', "Age, yrs": "85" },
    ]);
  });

  it("exportApp nests tables under the app", () => {
    const result = json.exportApp!({ appName: "Directory", tables: [table] }) as {
      content: string;
    };
    expect(JSON.parse(result.content)).toEqual({
      app: "Directory",
      tables: [
        {
          name: "People",
          rows: [
            { Name: "Ada", "Age, yrs": "36" },
            { Name: 'Grace "G" Hopper', "Age, yrs": "85" },
          ],
        },
      ],
    });
  });
});
