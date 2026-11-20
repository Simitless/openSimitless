import { describe, expect, it } from "vitest";
import { fieldsForView, shownFields } from "./shownFields";

const name = { id: "typ_name", config: {} };
const total = { id: "typ_total", config: { unit: "kg" } };
const working = { id: "typ_working", config: { hidden: true } };
const flag = { id: "typ_flag", config: { hidden: true } };
const fields = [name, working, total, flag];

describe("the fields that go on a screen", () => {
  it("leaves helper fields out and keeps the rest in order", () => {
    expect(shownFields(fields)).toEqual([name, total]);
  });

  it("takes only `hidden: true` for a helper", () => {
    // A stray truthy value is not the flag: the editor writes a boolean.
    const odd = { id: "typ_odd", config: { hidden: "yes" } };
    const bare = { id: "typ_bare", config: null };
    expect(shownFields([odd, bare])).toEqual([odd, bare]);
  });
});

describe("the fields a view is given", () => {
  it("is the shown ones when the view names none", () => {
    expect(fieldsForView(fields, {})).toEqual([name, total]);
    expect(fieldsForView(fields, null)).toEqual([name, total]);
  });

  it("keeps a helper the view was pointed at, in its place", () => {
    // A board grouped by a flag a workflow sets.
    expect(fieldsForView(fields, { groupByFieldId: "typ_flag" })).toEqual([name, total, flag]);
  });

  it("finds one named in a list", () => {
    expect(fieldsForView(fields, { visibleFieldIds: ["typ_name", "typ_working"] })).toEqual([
      name,
      working,
      total,
    ]);
  });

  it("is not fooled by config that only looks like a field", () => {
    expect(
      fieldsForView(fields, { pageSize: 25, title: "typ_", nested: { id: "typ_flag" } }),
    ).toEqual([name, total]);
  });
});
