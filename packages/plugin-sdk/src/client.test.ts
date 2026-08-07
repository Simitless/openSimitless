import { describe, expect, it } from "vitest";
import {
  type AppViewPlugin,
  ClientPluginRegistry,
  displayColorOf,
  expandSpanOccurrences,
} from "./client";

const noopView = (() => null) as unknown as AppViewPlugin["View"];

describe("ClientPluginRegistry app views (M44)", () => {
  it("registers, gets and lists app views by kind", () => {
    const registry = new ClientPluginRegistry();
    registry.register({
      name: "test-app-views",
      appViews: [
        { kind: "lists", name: "Lists", View: noopView },
        { kind: "sun", name: "Sun", View: noopView },
      ],
    });
    expect(registry.getAppView("sun")?.name).toBe("Sun");
    expect(registry.getAppView("missing")).toBeUndefined();
    expect(
      registry
        .listAppViews()
        .map((view) => view.kind)
        .sort(),
    ).toEqual(["lists", "sun"]);
  });

  it("rejects a duplicate app-view kind", () => {
    const registry = new ClientPluginRegistry();
    registry.register({ name: "a", appViews: [{ kind: "lists", name: "L", View: noopView }] });
    expect(() =>
      registry.register({ name: "b", appViews: [{ kind: "lists", name: "L2", View: noopView }] }),
    ).toThrow(/already registered/);
  });
});

const range = (from: string, to: string) => [new Date(from), new Date(to)] as const;

describe("expandSpanOccurrences (M14b recurrence)", () => {
  const span = { start: "2026-07-01T09:00", end: "2026-07-01T10:00" };

  it("yields a plain span once when it overlaps the range", () => {
    const [from, to] = range("2026-07-01T00:00", "2026-07-31T23:59");
    expect(expandSpanOccurrences(span, from, to)).toHaveLength(1);
    const [before, beforeEnd] = range("2026-08-01T00:00", "2026-08-31T23:59");
    expect(expandSpanOccurrences(span, before, beforeEnd)).toHaveLength(0);
  });

  it("expands weekly recurrence within the range", () => {
    const recurring = { ...span, recurrence: { freq: "weekly" } };
    const [from, to] = range("2026-07-01T00:00", "2026-07-31T23:59");
    const occurrences = expandSpanOccurrences(recurring, from, to);
    expect(occurrences.map((o) => o.start.getDate())).toEqual([1, 8, 15, 22, 29]);
    // Duration is preserved on every occurrence.
    expect(occurrences[1]!.end.getTime() - occurrences[1]!.start.getTime()).toBe(3_600_000);
  });

  it("honours interval and until", () => {
    const recurring = {
      ...span,
      recurrence: { freq: "daily", interval: 10, until: "2026-07-21" },
    };
    const [from, to] = range("2026-07-01T00:00", "2026-08-31T23:59");
    expect(expandSpanOccurrences(recurring, from, to).map((o) => o.start.getDate())).toEqual([
      1, 11, 21,
    ]);
  });

  it("expands monthly recurrence across the range only", () => {
    const recurring = { ...span, recurrence: { freq: "monthly" } };
    const [from, to] = range("2026-09-01T00:00", "2026-10-31T23:59");
    const occurrences = expandSpanOccurrences(recurring, from, to);
    expect(occurrences.map((o) => [o.start.getMonth() + 1, o.start.getDate()])).toEqual([
      [9, 1],
      [10, 1],
    ]);
  });

  it("ignores malformed values", () => {
    const [from, to] = range("2026-07-01T00:00", "2026-07-31T23:59");
    expect(expandSpanOccurrences(null, from, to)).toEqual([]);
    expect(expandSpanOccurrences("2026-07-01", from, to)).toEqual([]);
    expect(expandSpanOccurrences({ start: "garbage" }, from, to)).toEqual([]);
  });
});

describe("displayColorOf (B15 displc)", () => {
  const fields = [
    { id: "f-name", kind: "text", name: "Name", config: {} },
    { id: "f-tint", kind: "color", name: "Tint", config: {} },
  ];
  const entry = (data: Record<string, unknown>) => ({ data });

  it("reads the colour from the field the type names", () => {
    expect(
      displayColorOf(entry({ "f-tint": "#FF8800" }), fields, { displayColorField: "f-tint" }),
    ).toBe("#ff8800");
  });

  it("accepts the short hex form", () => {
    expect(
      displayColorOf(entry({ "f-tint": "#f80" }), fields, { displayColorField: "f-tint" }),
    ).toBe("#f80");
  });

  it("has no colour when the type names none", () => {
    expect(displayColorOf(entry({ "f-tint": "#ff8800" }), fields, {})).toBeNull();
    expect(displayColorOf(entry({ "f-tint": "#ff8800" }), fields, undefined)).toBeNull();
  });

  it("has no colour when the named field was deleted", () => {
    // A config outlives the field it points at; a stale id must not colour
    // anything, and must not read some other record's value by accident.
    expect(
      displayColorOf(entry({ "f-tint": "#ff8800" }), fields, { displayColorField: "gone" }),
    ).toBeNull();
  });

  it("refuses a value that is not a colour rather than emitting a broken style", () => {
    for (const value of ["red", "", "  ", "#12345", "javascript:alert(1)", 42, null]) {
      expect(
        displayColorOf(entry({ "f-tint": value }), fields, { displayColorField: "f-tint" }),
        `${String(value)} must not become a colour`,
      ).toBeNull();
    }
  });

  it("has no colour when the record simply has no value", () => {
    // Every view must be able to draw a record that has not been coloured.
    expect(displayColorOf(entry({}), fields, { displayColorField: "f-tint" })).toBeNull();
  });
});
