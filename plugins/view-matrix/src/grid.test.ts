import type { FieldLike, MatrixAnswer } from "@simitless/plugin-sdk/client";
import { describe, expect, it } from "vitest";
import { editorOf, gridOf, tally, typedValue } from "./grid";

const heading = (key: string) => ({ key, label: key });
const answer: MatrixAnswer = {
  rows: [heading("lille"), heading("lyon"), heading("nice")],
  columns: [heading("total"), heading("esso")],
  cells: [
    { id: "1", row: "lille", column: "total", value: "Open" },
    { id: "2", row: "lille", column: "total", value: "Refused" },
    { id: "3", row: "lyon", column: "total", hidden: true },
  ],
  groups: null,
  names: { refs: {}, users: {} },
  truncated: { rows: false, columns: false, cells: false },
};
const status = {
  id: "s",
  name: "Status",
  kind: "dropdownselect",
  config: { options: ["Refused", "Open", "Asked"], optionColors: { Open: "#00ff00" } },
} as unknown as FieldLike;

describe("gridOf", () => {
  it("keeps every heading, and every record of a square", () => {
    const grid = gridOf(answer, {});
    expect(grid.rows).toHaveLength(3);
    expect(grid.at("lille", "total").map((cell) => cell.id)).toEqual(["1", "2"]);
    expect(grid.at("nice", "esso")).toEqual([]);
  });
  it("hides what has nothing to show, a filtered-out record included", () => {
    const grid = gridOf(answer, { emptyRows: true, emptyColumns: true });
    expect(grid.rows.map((row) => row.key)).toEqual(["lille"]);
    expect(grid.columns.map((column) => column.key)).toEqual(["total"]);
  });
});

it("tally counts what is said, in the options' order, and what is not", () => {
  expect(tally(gridOf(answer, {}), status)).toEqual({
    // Six squares, one with two records and one whose record is filtered out.
    empty: 4,
    said: [
      { label: "Refused", count: 1, colour: null },
      { label: "Open", count: 1, colour: "#00ff00" },
    ],
  });
});

it("typedValue reads a comma, and refuses a word for a number", () => {
  expect(typedValue("number", "12,5")).toBe(12.5);
  expect(typedValue("number", "soon")).toBeUndefined();
  expect(typedValue("text", " ")).toBeNull();
});

it("editorOf leaves a link to the record's own form", () => {
  expect(editorOf(status)).toBe("options");
  expect(editorOf({ ...status, kind: "objectselect" })).toBeNull();
});
