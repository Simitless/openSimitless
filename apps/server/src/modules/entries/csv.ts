import type { FieldConfig, PluginRegistry } from "@simitless/plugin-sdk";
import type { FieldRow } from "./validate";

function escapeCsvCell(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/** Build CSV using each field plugin's toText (legacy data/export/dataOut). */
export function entriesToCsv(
  fields: FieldRow[],
  rows: { data: Record<string, unknown> }[],
  registry: PluginRegistry,
): string {
  const header = fields.map((field) => escapeCsvCell(field.name)).join(",");
  const lines = rows.map((row) =>
    fields
      .map((field) => {
        const value = row.data[field.id];
        if (value === undefined || value === null) return "";
        const plugin = registry.getFieldType(field.kind);
        const text = plugin?.toText
          ? plugin.toText(value, (field.config ?? {}) as FieldConfig)
          : String(value);
        return escapeCsvCell(text);
      })
      .join(","),
  );
  return [header, ...lines].join("\r\n");
}

/**
 * Convert imported CSV rows into entry data payloads using each field
 * plugin's deserialize (legacy data/import joint mapping).
 */
export function rowsToEntryData(
  fields: FieldRow[],
  columns: (string | null)[],
  rows: string[][],
  registry: PluginRegistry,
): Record<string, unknown>[] {
  const fieldsById = new Map(fields.map((field) => [field.id, field]));
  return rows.map((row) => {
    const data: Record<string, unknown> = {};
    columns.forEach((fieldId, index) => {
      if (!fieldId) return;
      const field = fieldsById.get(fieldId);
      const raw = row[index];
      if (!field || raw === undefined || raw === "") return;
      const plugin = registry.getFieldType(field.kind);
      const config = (field.config ?? {}) as FieldConfig;
      const value = plugin?.deserialize ? plugin.deserialize(raw, config) : raw;
      if (value !== null && value !== undefined && value !== "") data[fieldId] = value;
    });
    return data;
  });
}
