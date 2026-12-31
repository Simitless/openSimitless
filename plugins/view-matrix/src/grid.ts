import { type FieldLike, fieldValueColor, type MatrixAnswer } from "@simitless/plugin-sdk/client";

/** The pure half of the matrix view (B170). */

export type Cell = MatrixAnswer["cells"][number];

export interface Grid {
  rows: MatrixAnswer["rows"];
  columns: MatrixAnswer["columns"];
  /** Usually one record a square; two is a duplicate, and both are shown. */
  at: (row: string, column: string) => Cell[];
}

/** JSON, because an option can contain any separator somebody could pick. */
const square = (row: string, column: string) => JSON.stringify([row, column]);

export function gridOf(
  answer: MatrixAnswer,
  hide: { emptyRows?: boolean; emptyColumns?: boolean },
): Grid {
  const cells = new Map<string, Cell[]>();
  const used = { rows: new Set<string>(), columns: new Set<string>() };
  for (const cell of answer.cells) {
    const key = square(cell.row, cell.column);
    cells.set(key, [...(cells.get(key) ?? []), cell]);
    // What the filter hides does not keep a row on screen: "to open" with the
    // empty rows hidden is the list of sites that have something to open.
    if (cell.hidden) continue;
    used.rows.add(cell.row);
    used.columns.add(cell.column);
  }
  return {
    rows: answer.rows.filter((row) => !hide.emptyRows || used.rows.has(row.key)),
    columns: answer.columns.filter((column) => !hide.emptyColumns || used.columns.has(column.key)),
    at: (row, column) => cells.get(square(row, column)) ?? [],
  };
}

export type Editor = "options" | "toggle" | "number" | "date" | "text" | null;

/** How a square is changed in place; null for what needs the record's own form. */
export function editorOf(field: FieldLike): Editor {
  if (["dropdownselect", "valueselect", "buttonselect"].includes(field.kind)) return "options";
  if (["checkbox", "toggle", "checkicon"].includes(field.kind)) return "toggle";
  if (["number", "money", "rating"].includes(field.kind)) return "number";
  if (field.kind === "date") return "date";
  if (field.kind === "text") return "text";
  return null;
}

export function optionsOf(field: FieldLike): string[] {
  return Array.isArray(field.config.options) ? (field.config.options as unknown[]).map(String) : [];
}

/** What somebody typed, as the field stores it; `undefined` when it is not one. */
export function typedValue(editor: Editor, text: string): unknown {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  if (editor !== "number") return trimmed;
  const parsed = Number(trimmed.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : undefined;
}

export interface Count {
  label: string;
  count: number;
  colour: string | null;
}

/** How many squares say each thing, and how many say nothing yet. */
export function tally(grid: Grid, field: FieldLike): { said: Count[]; empty: number } {
  const counts = new Map<string, number>(optionsOf(field).map((option) => [option, 0]));
  let empty = 0;
  // Of anything else there would be as many as there are squares.
  const counted = editorOf(field) === "options";
  for (const row of grid.rows)
    for (const column of grid.columns) {
      const cells = grid.at(row.key, column.key);
      if (cells.length === 0) empty++;
      for (const cell of cells) {
        if (cell.hidden || !counted || typeof cell.value !== "string") continue;
        counts.set(cell.value, (counts.get(cell.value) ?? 0) + 1);
      }
    }
  return {
    empty,
    said: [...counts]
      .filter(([, count]) => count > 0)
      .map(([label, count]) => ({ label, count, colour: fieldValueColor(field, label) })),
  };
}
