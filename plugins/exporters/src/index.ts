import {
  definePlugin,
  type ExportAppInput,
  type ExporterPlugin,
  type ExportTableInput,
} from "@simitless/plugin-sdk";

/**
 * Built-in exporters (legacy data/export). Each turns resolved records into
 * a downloadable file using the host-provided `toText` resolver, so the
 * package stays platform-independent. New formats (XLSX, feeds, pushes to
 * other platforms) ship as their own packages registering more exporters.
 */

function escapeCsvCell(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

function tableToCsv(input: ExportTableInput): string {
  const header = input.fields.map((field) => escapeCsvCell(field.name)).join(",");
  const lines = input.rows.map((row) =>
    input.fields
      .map((field) => {
        const value = row.data[field.id];
        if (value === undefined || value === null) return "";
        return escapeCsvCell(input.toText(field, value));
      })
      .join(","),
  );
  return [header, ...lines].join("\r\n");
}

/** Rows as objects keyed by field NAME, values as plain text. */
function tableToJsonRows(input: ExportTableInput): Record<string, string>[] {
  // Two fields can share a name; disambiguate so a JSON key isn't silently
  // overwritten (which would drop a whole column of data). The first keeps the
  // bare name; later collisions get a " (2)", " (3)"… suffix.
  const keyByFieldId = new Map<string, string>();
  const used = new Map<string, number>();
  for (const field of input.fields) {
    const count = (used.get(field.name) ?? 0) + 1;
    used.set(field.name, count);
    keyByFieldId.set(field.id, count === 1 ? field.name : `${field.name} (${count})`);
  }
  return input.rows.map((row) => {
    const record: Record<string, string> = {};
    for (const field of input.fields) {
      const value = row.data[field.id];
      record[keyByFieldId.get(field.id) as string] =
        value === undefined || value === null ? "" : input.toText(field, value);
    }
    return record;
  });
}

const csvExporter: ExporterPlugin = {
  kind: "csv",
  label: "CSV",
  exportTable(input) {
    return { content: tableToCsv(input), contentType: "text/csv; charset=utf-8", extension: "csv" };
  },
  // No exportApp: the platform zips the per-table CSV outputs.
};

const jsonExporter: ExporterPlugin = {
  kind: "json",
  label: "JSON",
  exportTable(input) {
    return {
      content: JSON.stringify(tableToJsonRows(input), null, 2),
      contentType: "application/json; charset=utf-8",
      extension: "json",
    };
  },
  exportApp(input: ExportAppInput) {
    const app = {
      app: input.appName,
      tables: input.tables.map((table) => ({
        name: table.tableName,
        rows: tableToJsonRows(table),
      })),
    };
    return {
      content: JSON.stringify(app, null, 2),
      contentType: "application/json; charset=utf-8",
      extension: "json",
    };
  },
};

export default definePlugin({
  name: "@simitless/exporters",
  version: "0.1.0",
  exporters: [csvExporter, jsonExporter],
});
