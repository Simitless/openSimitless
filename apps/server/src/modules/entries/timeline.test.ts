import { describe, expect, it } from "vitest";
import { registry } from "../../plugins";
import { changesBetween, datedBy, mergePage, parseCursor } from "./timeline";
import type { FieldRow } from "./validate";

const fields: FieldRow[] = [
  { id: "a", kind: "text", name: "Stage", config: {} },
  { id: "b", kind: "money", name: "Amount", config: { currency: "EUR" } },
  { id: "c", kind: "calculation", name: "Total", config: {} },
  { id: "d", kind: "password", name: "Code", config: {} },
  { id: "e", kind: "date", name: "Met on", config: {} },
];
const changes = (before: Record<string, unknown>, after: Record<string, unknown>) =>
  changesBetween(fields, before, after, registry, "UTC");

describe("changesBetween", () => {
  it("says what each field was and became, as it reads", () => {
    expect(changes({ a: "Lead", b: 10 }, { a: "Won", b: 10.5 })).toEqual([
      { field: "Stage", from: "Lead", to: "Won" },
      { field: "Amount", from: "10.00 EUR", to: "10.50 EUR" },
    ]);
  });
  it("leaves out what nobody edited, and nothing becoming nothing", () => {
    expect(changes({ c: 1, a: "" }, { c: 2, a: null })).toEqual([]);
  });
  it("names a secret and keeps its value to itself", () => {
    expect(changes({ d: "old" }, { d: "new" })).toEqual([{ field: "Code" }]);
  });
  it("cuts a long text", () => {
    expect(changes({}, { a: "x".repeat(500) })[0]!.to!.length).toBeLessThan(130);
  });
});

describe("a page of the timeline", () => {
  const at = "2026-05-01T10:00:00.000Z";
  const earlier = "2026-04-01T10:00:00.000Z";

  it("is newest first across sources, and says where it stopped", () => {
    const { items, next } = mergePage(
      [
        [{ at: earlier, id: "x1" }],
        [
          { at, id: "y1" },
          { at, id: "y2" },
        ],
      ],
      2,
    );
    expect(items.map((item) => item.id)).toEqual(["y2", "y1"]);
    expect(parseCursor(next!)).toEqual({ at, id: "y1" });
  });
  it("has no next when everything fitted", () => {
    expect(mergePage([[{ at, id: "a" }]], 1).next).toBeNull();
  });
  it.each(["", "nonsense", "|a", "2026-05-01T10:00:00.000Z|a'b"])("reads %j as the start", (raw) =>
    expect(parseCursor(raw)).toBeNull(),
  );
});

describe("datedBy", () => {
  it("takes the table's date field, and when it was added otherwise", () => {
    expect(datedBy({ timelineDate: "e" }, fields)).toMatchObject({ id: "e" });
    expect(datedBy({ timelineDate: "never" }, fields)).toBe("never");
    for (const config of [null, {}, { timelineDate: "gone" }, { timelineDate: "a" }])
      expect(datedBy(config, fields)).toBe("added");
  });
});
