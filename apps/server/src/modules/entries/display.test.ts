import { describe, expect, it } from "vitest";
import { registry } from "../../plugins";
import { collectRefIds, displayValueOf, fullPathTypeIds } from "./display";
import type { FieldRow } from "./validate";

const field = (id: string, kind: string): FieldRow => ({ id, kind, name: id, config: {} });

describe("displayValueOf (M10 entry labels)", () => {
  it("prefers text-ish fields over declaration order", () => {
    const fields = [field("f-price", "number"), field("f-name", "text")];
    expect(
      displayValueOf(fields, { "f-price": 9, "f-name": "Widget" }, registry, "abcd1234-x", "UTC"),
    ).toBe("Widget");
  });

  it("falls back to any non-empty toText, then to a short id", () => {
    const fields = [field("f-name", "text"), field("f-price", "number")];
    expect(displayValueOf(fields, { "f-price": 9 }, registry, "abcd1234-x", "UTC")).toBe("9");
    expect(displayValueOf(fields, {}, registry, "abcd1234-xyz", "UTC")).toBe("#abcd1234");
  });

  it("honours configured label fields in order (legacy displ)", () => {
    const fields = [field("f-first", "text"), field("f-last", "text"), field("f-note", "text")];
    const data = { "f-first": "Ada", "f-last": "Lovelace", "f-note": "note" };
    expect(
      displayValueOf(fields, data, registry, "e-1", "UTC", {
        displayFields: ["f-last", "f-first"],
      }),
    ).toBe("Lovelace Ada");
  });

  it("skips deleted/empty label fields and falls back when all are empty", () => {
    const fields = [field("f-name", "text"), field("f-code", "text")];
    // A field id that no longer exists is ignored, not an error.
    expect(
      displayValueOf(fields, { "f-name": "Widget" }, registry, "e-1", "UTC", {
        displayFields: ["f-gone", "f-name"],
      }),
    ).toBe("Widget");
    // Every configured field empty on this row: heuristic label, not "".
    expect(
      displayValueOf(fields, { "f-name": "Widget" }, registry, "e-1", "UTC", {
        displayFields: ["f-code"],
      }),
    ).toBe("Widget");
  });
});

const relation = (id: string, kind: string, targetTypeId: string): FieldRow => ({
  id,
  kind,
  name: id,
  config: { targetTypeId },
});

describe("collectRefIds (M10 relation/user resolution)", () => {
  it("groups relation references by the table they live in, and splits out users", () => {
    const fields = [
      relation("f-rel", "objectselect", "typ-a"),
      relation("f-multi", "multiselect", "typ-b"),
      field("f-user", "userselect"),
      field("f-name", "text"),
    ];
    const rows = [
      { data: { "f-rel": "e-1", "f-multi": ["e-2", "e-3"], "f-user": "u-1", "f-name": "x" } },
      { data: { "f-rel": "e-1", "f-user": null } },
    ];
    const { entryIdsByType, userIds } = collectRefIds(fields, rows);
    expect(entryIdsByType.get("typ-a")).toEqual(["e-1"]);
    expect(entryIdsByType.get("typ-b")).toEqual(["e-2", "e-3"]);
    expect(userIds).toEqual(["u-1"]);
  });

  it("skips a relation field with no target table rather than guessing one", () => {
    // Its values are bare ids with nothing to say where they live. Reading
    // them out of the wrong table would return nothing and look like an empty
    // reference; leaving them out says so honestly.
    const fields = [field("f-orphan", "objectselect")];
    const { entryIdsByType } = collectRefIds(fields, [{ data: { "f-orphan": "e-9" } }]);
    expect([...entryIdsByType]).toEqual([]);
  });
});

describe("fullPathTypeIds (B30, legacy showfullLink)", () => {
  const relation = (id: string, config: Record<string, unknown>): FieldRow => ({
    id,
    kind: "objectselect",
    name: id,
    config,
  });

  it("collects the target types of fullPath relation fields only", () => {
    const fields = [
      relation("f-a", { targetTypeId: "typ-a", fullPath: true }),
      relation("f-b", { targetTypeId: "typ-b" }),
      field("f-name", "text"),
    ];
    expect([...fullPathTypeIds(fields)]).toEqual(["typ-a"]);
  });

  it("ignores a fullPath field with no target", () => {
    expect([...fullPathTypeIds([relation("f-x", { fullPath: true })])]).toEqual([]);
  });
});

describe("collectRefIds over wire-shaped rows (M62 Cell envelopes)", () => {
  it("unwraps { kind, value } cells — the enriched list's actual input", () => {
    const fields: FieldRow[] = [
      { id: "f-rel", kind: "objectselect", name: "rel", config: { targetTypeId: "typ-a" } },
      { id: "f-multi", kind: "multiselect", name: "multi", config: { targetTypeId: "typ-b" } },
      { id: "f-user", kind: "userselect", name: "user", config: {} },
    ];
    const rows = [
      {
        data: {
          "f-rel": { kind: "objectselect", value: "e-1" },
          "f-multi": { kind: "multiselect", value: ["e-2", "e-3"] },
          "f-user": { kind: "userselect", value: "u-1" },
        },
      },
    ];
    const { entryIdsByType, userIds } = collectRefIds(fields, rows);
    expect(entryIdsByType.get("typ-a")).toEqual(["e-1"]);
    expect(entryIdsByType.get("typ-b")).toEqual(["e-2", "e-3"]);
    expect(userIds).toEqual(["u-1"]);
  });

  it("an invalid cell's null value collects nothing", () => {
    const fields: FieldRow[] = [
      { id: "f-rel", kind: "objectselect", name: "rel", config: { targetTypeId: "typ-a" } },
    ];
    const rows = [{ data: { "f-rel": { kind: "objectselect", value: null } } }];
    expect([...collectRefIds(fields, rows).entryIdsByType]).toEqual([]);
  });
});
