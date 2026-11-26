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
  /** The workspace's: an export is text the server writes (B110, #393). */
  zone: string,
): string {
  const header = fields.map((field) => escapeCsvCell(field.name)).join(",");
  const lines = rows.map((row) =>
    fields
      .map((field) => {
        const value = row.data[field.id];
        if (value === undefined || value === null) return "";
        const plugin = registry.getFieldType(field.kind);
        const text = plugin?.toText
          ? plugin.toText(value, (field.config ?? {}) as FieldConfig, { zone })
          : String(value);
        return escapeCsvCell(text);
      })
      .join(","),
  );
  return [header, ...lines].join("\r\n");
}

/**
 * B19 — per-column converter settings (legacy data/import per-column
 * options): the raw cell is normalised BEFORE the field plugin's
 * deserialize, so European exports import without hand-editing.
 */
export interface ColumnOption {
  /** "1 234,56" → 1234.56 (comma decimal, space/nbsp thousands). */
  decimalComma?: boolean;
  /** Day-first or month-first dates → ISO (yyyy-mm-dd[ time] kept as-is). */
  dateFormat?: "dmy" | "mdy";
  /** Custom list separator (default deserializers split on , and ;). */
  split?: string;
}

export function applyColumnOption(raw: string, option: ColumnOption | null | undefined): string {
  if (!option) return raw;
  let text = raw;
  if (option.split && option.split !== "," && option.split !== ";") {
    text = text
      .split(option.split)
      .map((item) => item.trim())
      .filter(Boolean)
      .join(",");
  }
  if (option.decimalComma) {
    const compact = text.replaceAll(/[\s  ]/g, "");
    if (/^-?\d{1,3}(\.\d{3})*(,\d+)?$/.test(compact) || /^-?\d+(,\d+)?$/.test(compact)) {
      text = compact.replaceAll(".", "").replace(",", ".");
    }
  }
  if (option.dateFormat) {
    const match = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})(.*)$/.exec(text.trim());
    if (match) {
      const [, a, b, year, rest] = match as unknown as [string, string, string, string, string];
      const [day, month] = option.dateFormat === "dmy" ? [a, b] : [b, a];
      text = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}${rest ?? ""}`;
    }
  }
  return text;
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
  /**
   * Where the file was written, for a cell with a wall clock and no zone: the
   * importer's (B110's second rule, #391). It was UTC, or the server's own
   * zone for the space form.
   */
  zone: string,
  columnOptions?: (ColumnOption | null)[],
): Record<string, unknown>[] {
  const fieldsById = new Map(fields.map((field) => [field.id, field]));
  return rows.map((row) => {
    const data: Record<string, unknown> = {};
    columns.forEach((fieldId, index) => {
      if (!fieldId) return;
      const field = fieldsById.get(fieldId);
      const raw = row[index];
      if (!field || raw === undefined || raw === "") return;
      const cell = applyColumnOption(raw, columnOptions?.[index]);
      const plugin = registry.getFieldType(field.kind);
      const config = (field.config ?? {}) as FieldConfig;
      const value = plugin?.deserialize ? plugin.deserialize(cell, config, { zone }) : cell;
      if (value !== null && value !== undefined && value !== "") data[fieldId] = value;
    });
    return data;
  });
}
