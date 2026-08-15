import { describe, expect, it } from "vitest";
import {
  type AppViewPlugin,
  ClientPluginRegistry,
  contrastOf,
  displayColorOf,
  expandSpanOccurrences,
  isViewEligible,
  optionColorsOf,
} from "./client.js";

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

describe("displayColorOf through an option palette (B15 displc, option colours)", () => {
  const status = {
    id: "f-status",
    kind: "dropdownselect",
    name: "Status",
    config: {
      options: ["Todo", "Blocked", "Done"],
      optionColors: { Blocked: "#DC2626", Done: "#16a34a" },
    },
  };
  const rank = {
    id: "f-rank",
    kind: "indexselect",
    name: "Rank",
    config: { options: ["low", "high"], optionColors: { "1": "#ff0000" } },
  };
  const tags = {
    id: "f-tags",
    kind: "multinamedselect",
    name: "Tags",
    config: { optionColors: { urgent: "#f00", later: "#00f" } },
  };
  const fields = [status, rank, tags];
  const entry = (data: Record<string, unknown>) => ({ data });
  const colorOf = (data: Record<string, unknown>, fieldId: string) =>
    displayColorOf(entry(data), fields, { displayColorField: fieldId });

  it("resolves the record's value through the field's palette", () => {
    // The far commoner way people colour records: by their status, not by
    // maintaining a hex value on every row.
    expect(colorOf({ "f-status": "Blocked" }, "f-status")).toBe("#dc2626");
    expect(colorOf({ "f-status": "Done" }, "f-status")).toBe("#16a34a");
  });

  it("leaves an option with no colour uncoloured", () => {
    // A partly-filled palette is normal — one status is red, the rest are
    // ordinary — and must not fall back to some other option's colour.
    expect(colorOf({ "f-status": "Todo" }, "f-status")).toBeNull();
  });

  it("keys numbers too, for a field that stores the option's position", () => {
    expect(colorOf({ "f-rank": 1 }, "f-rank")).toBe("#ff0000");
    expect(colorOf({ "f-rank": 0 }, "f-rank")).toBeNull();
  });

  it("takes the first coloured value of a multi-value field", () => {
    // A record has one display colour. First ticked that has one is at least
    // the order the person ticked them in.
    expect(colorOf({ "f-tags": ["later", "urgent"] }, "f-tags")).toBe("#00f");
    expect(colorOf({ "f-tags": ["unknown", "urgent"] }, "f-tags")).toBe("#f00");
    expect(colorOf({ "f-tags": [] }, "f-tags")).toBeNull();
  });

  it("ignores palette entries that are not colours", () => {
    // Config is user-authored and travels through imports; a junk entry is
    // "no colour", never a style attribute carrying whatever was in there.
    const junk = [
      {
        id: "f-x",
        kind: "dropdownselect",
        name: "X",
        config: {
          optionColors: { a: "red", b: "", c: "javascript:alert(1)", d: 42, e: "#12345" },
        },
      },
    ];
    for (const value of ["a", "b", "c", "d", "e"]) {
      expect(
        displayColorOf(entry({ "f-x": value }), junk, { displayColorField: "f-x" }),
        `${value} must not become a colour`,
      ).toBeNull();
    }
  });

  it("ignores a palette that is not an object", () => {
    for (const optionColors of [["#f00"], "#f00", 7, null]) {
      const broken = [{ id: "f-y", kind: "dropdownselect", name: "Y", config: { optionColors } }];
      expect(
        displayColorOf(entry({ "f-y": "0" }), broken, { displayColorField: "f-y" }),
      ).toBeNull();
    }
  });
});

describe("optionColorsOf", () => {
  it("returns an empty palette rather than undefined when there is none", () => {
    // Callers iterate it to decide whether a field can colour a record; an
    // empty object keeps that a one-liner at every call site.
    expect(optionColorsOf(undefined)).toEqual({});
    expect(optionColorsOf({})).toEqual({});
  });

  it("normalises to lower case, so two spellings of one colour compare equal", () => {
    expect(optionColorsOf({ optionColors: { a: "#FF8800", b: "  #f80  " } })).toEqual({
      a: "#ff8800",
      b: "#f80",
    });
  });
});

describe("contrastOf (legacy getContrastYIQ, shared with the app palette)", () => {
  it("puts dark text on light backgrounds and light text on dark ones", () => {
    expect(contrastOf("#ffffff")).toBe("black");
    expect(contrastOf("#000000")).toBe("white");
    expect(contrastOf("#ffff00")).toBe("black"); // yellow is light despite saturation
    expect(contrastOf("#2563eb")).toBe("white"); // the default brand blue
  });

  it("reads the short hex form the same as the long one", () => {
    expect(contrastOf("#fff")).toBe(contrastOf("#ffffff"));
    expect(contrastOf("#000")).toBe(contrastOf("#000000"));
  });

  it("treats an unreadable colour as dark", () => {
    // White on an unknown background beats black on it: the failure mode is
    // "hard to read", not "invisible".
    expect(contrastOf("chartreuse")).toBe("white");
    expect(contrastOf("")).toBe("white");
  });
});

describe("isViewEligible (M43 item 8, legacy eligibleDisplayAs)", () => {
  const CAL = { requires: [{ kinds: ["date", "datetime", "startend"] }] };
  const CHECK = { requires: [{ kinds: ["text"] }, { kinds: ["checkbox", "toggle"] }] };

  it("a view with no requirements is always offered", () => {
    expect(isViewEligible({}, [])).toBe(true);
  });

  it("one required role, satisfied by any listed kind", () => {
    expect(isViewEligible(CAL, [{ kind: "text" }])).toBe(false);
    expect(isViewEligible(CAL, [{ kind: "text" }, { kind: "startend" }])).toBe(true);
  });

  it("every role must be filled, and one field cannot fill two", () => {
    // Two roles, one field that only matches the first: not eligible. (One
    // field CAN fill two roles when its kind appears in both lists — legacy
    // combined per-role candidates the same way, so this stays permissive.)
    expect(isViewEligible(CHECK, [{ kind: "text" }])).toBe(false);
    expect(isViewEligible(CHECK, [{ kind: "text" }, { kind: "toggle" }])).toBe(true);
  });

  it("a sub-table counts as a child of kind object (the tree view's need)", () => {
    const TREE = { requires: [{ kinds: ["object"] }] };
    expect(isViewEligible(TREE, [{ kind: "text" }])).toBe(false);
    expect(isViewEligible(TREE, [{ kind: "object" }])).toBe(true);
  });
});
