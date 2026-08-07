import { describe, expect, it } from "vitest";
import { statsScope, toggleSelected } from "./selection";

describe("toggleSelected", () => {
  it("appends in tick order, not in row order", () => {
    let selected = toggleSelected([], "c", true);
    selected = toggleSelected(selected, "a", true);
    selected = toggleSelected(selected, "b", true);
    expect(selected).toEqual(["c", "a", "b"]);
  });

  it("does not duplicate an already-ticked record", () => {
    const selected = toggleSelected(["a"], "a", true);
    expect(selected).toEqual(["a"]);
  });

  it("removes on untick, and leaves the rest in order", () => {
    expect(toggleSelected(["a", "b", "c"], "b", false)).toEqual(["a", "c"]);
  });

  it("unticking something not ticked is a no-op", () => {
    expect(toggleSelected(["a"], "z", false)).toEqual(["a"]);
  });

  it("never mutates the input", () => {
    const before = ["a"];
    toggleSelected(before, "b", true);
    toggleSelected(before, "a", false);
    expect(before).toEqual(["a"]);
  });
});

describe("statsScope", () => {
  const rows = [{ id: "a" }, { id: "b" }, { id: "c" }];

  it("describes everything loaded when nothing is ticked", () => {
    expect(statsScope(rows, [])).toEqual({ rows, scoped: false });
  });

  it("narrows to the ticked rows", () => {
    expect(statsScope(rows, ["c", "a"])).toEqual({
      rows: [{ id: "a" }, { id: "c" }],
      scoped: true,
    });
  });

  it("keeps the rows in row order, not tick order", () => {
    // Statistics are order-free, but the panel renders from this list too;
    // reshuffling the loaded page under it would be a surprise.
    expect(statsScope(rows, ["c", "b"]).rows.map((row) => row.id)).toEqual(["b", "c"]);
  });

  it("ignores ids this view never loaded, and still reports itself scoped", () => {
    // Select-all-matching holds every id in the result set; the view holds a
    // page. The panel must say it is describing a subset either way.
    expect(statsScope(rows, ["a", "off-page-1", "off-page-2"])).toEqual({
      rows: [{ id: "a" }],
      scoped: true,
    });
  });

  it("a selection that names nothing loaded yields no rows, not every row", () => {
    expect(statsScope(rows, ["off-page"])).toEqual({ rows: [], scoped: true });
  });
});
