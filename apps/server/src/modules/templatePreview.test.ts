import { describe, expect, it } from "vitest";
import { previewSummary, templatePreview } from "./templatePreview";

const definition = {
  version: 1,
  name: "Book Collection",
  icon: "📚",
  types: [
    { id: "t1", parentId: null, kind: "object", name: "Books", config: {}, sortOrder: 1 },
    {
      id: "f1",
      parentId: "t1",
      kind: "text",
      name: "Title",
      config: { required: true },
      sortOrder: 0,
    },
    { id: "f2", parentId: "t1", kind: "number", name: "Year", config: {}, sortOrder: 1 },
    { id: "t2", parentId: "t1", kind: "object", name: "Loans", config: {}, sortOrder: 2 },
    { id: "f3", parentId: "t2", kind: "date", name: "Due", config: {}, sortOrder: 0 },
    { id: "t3", parentId: null, kind: "object", name: "Members", config: {}, sortOrder: 0 },
    { id: "f4", parentId: "t3", kind: "email", name: "Email", config: {}, sortOrder: 0 },
  ],
  perspectives: [
    { id: "p1", viewKind: "kanban" },
    { id: "p2", viewKind: "calendar" },
  ],
  dashboards: [{ id: "d1" }],
  workflows: [],
  mainView: { kind: "type", config: {} },
  config: { description: "Catalogue books and track loans." },
};

describe("templatePreview", () => {
  const preview = templatePreview(definition);

  it("lists root tables in sort order with their own fields only", () => {
    expect(preview.tables.map((table) => table.name)).toEqual(["Members", "Books"]);
    const books = preview.tables.find((table) => table.name === "Books")!;
    expect(books.fields).toEqual([
      { name: "Title", kind: "text", required: true },
      { name: "Year", kind: "number", required: false },
    ]);
  });

  it("reports nested tables separately, with their field counts", () => {
    const books = preview.tables.find((table) => table.name === "Books")!;
    expect(books.subTables).toEqual([{ name: "Loans", fieldCount: 1 }]);
    // A sub-table is not promoted to a root table.
    expect(preview.tables.map((table) => table.name)).not.toContain("Loans");
  });

  it("counts every table and field, including nested ones", () => {
    expect(preview.counts).toEqual({
      tables: 3,
      fields: 4,
      perspectives: 2,
      dashboards: 1,
      workflows: 0,
      records: 0,
    });
  });

  it("collects the view kinds on offer, ignoring the plain table home view", () => {
    expect(preview.views).toEqual(["calendar", "kanban"]);
    expect(templatePreview({ ...definition, mainView: { kind: "map" } }).views).toContain("map");
  });

  it("carries name, icon and description", () => {
    expect(preview.name).toBe("Book Collection");
    expect(preview.icon).toBe("📚");
    expect(preview.description).toBe("Catalogue books and track loans.");
  });

  it("degrades instead of throwing on malformed or empty definitions", () => {
    for (const bad of [null, undefined, {}, { types: "nope" }, { types: [{}] }]) {
      const result = templatePreview(bad);
      expect(Array.isArray(result.tables)).toBe(true);
      expect(result.counts.fields).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("previewSummary", () => {
  it("prefers the template's own description", () => {
    expect(previewSummary(templatePreview(definition))).toBe("Catalogue books and track loans.");
  });

  it("falls back to naming the tables", () => {
    const summary = previewSummary(templatePreview({ ...definition, config: {} }));
    expect(summary).toContain("Members");
    expect(summary).toContain("4 fields");
  });
});
