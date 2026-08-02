import type { ImportedTable, ImporterPlugin } from "@simitless/plugin-sdk/client";
import { defineClientPlugin } from "@simitless/plugin-sdk/client";
import Papa from "papaparse";

/**
 * M44 Phase 3: `ImporterPlugin`. CSV parsing used to be inline in
 * `ImportPanel.tsx`; everything downstream of it (fuzzy column-mapping,
 * per-column converter options, nested-parent resolution, the AI mapping
 * suggestion, the final `/import` call) was already format-agnostic, so
 * this is the one piece that actually needed extracting to make room for
 * a second importer (Excel, most likely, next).
 */

function parse(file: File): Promise<ImportedTable> {
  return new Promise((resolve, reject) => {
    Papa.parse<string[]>(file, {
      skipEmptyLines: true,
      complete: (parsed) => {
        const all = parsed.data;
        const [header, ...rows] = all;
        resolve({ header: header ?? [], rows });
      },
      error: (error: Error) => reject(error),
    });
  });
}

const csv: ImporterPlugin = {
  kind: "csv",
  label: "CSV",
  accept: ".csv,text/csv",
  parse,
};

export default defineClientPlugin({
  name: "@simitless/importer-csv",
  importers: [csv],
});
