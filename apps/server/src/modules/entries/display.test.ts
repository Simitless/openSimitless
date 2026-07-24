import { describe, expect, it } from "vitest";
import { registry } from "../../plugins";
import { collectRefIds, displayValueOf } from "./display";
import type { FieldRow } from "./validate";

const field = (id: string, kind: string): FieldRow => ({ id, kind, name: id, config: {} });

describe("displayValueOf (M10 entry labels)", () => {
  it("prefers text-ish fields over declaration order", () => {
    const fields = [field("f-price", "number"), field("f-name", "text")];
    expect(
      displayValueOf(fields, { "f-price": 9, "f-name": "Widget" }, registry, "abcd1234-x"),
    ).toBe("Widget");
  });

  it("falls back to any non-empty toText, then to a short id", () => {
    const fields = [field("f-name", "text"), field("f-price", "number")];
    expect(displayValueOf(fields, { "f-price": 9 }, registry, "abcd1234-x")).toBe("9");
    expect(displayValueOf(fields, {}, registry, "abcd1234-xyz")).toBe("#abcd1234");
  });
});

describe("collectRefIds (M10 relation/user resolution)", () => {
  it("splits relation and user references, ignoring other kinds", () => {
    const fields = [
      field("f-rel", "objectselect"),
      field("f-multi", "multiselect"),
      field("f-user", "userselect"),
      field("f-name", "text"),
    ];
    const rows = [
      { data: { "f-rel": "e-1", "f-multi": ["e-2", "e-3"], "f-user": "u-1", "f-name": "x" } },
      { data: { "f-rel": "e-1", "f-user": null } },
    ];
    const { entryIds, userIds } = collectRefIds(fields, rows);
    expect(entryIds.sort()).toEqual(["e-1", "e-2", "e-3"]);
    expect(userIds).toEqual(["u-1"]);
  });
});
