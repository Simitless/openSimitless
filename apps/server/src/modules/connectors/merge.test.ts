import { describe, expect, it } from "vitest";
import { registry } from "../../plugins";
import {
  type Agreed,
  agreedAfter,
  agreedOfNew,
  columnError,
  type FieldPair,
  meet,
  mergeRecord,
  SENDABLE,
  twoWayError,
} from "./merge";

const both: FieldPair[] = [
  { fieldId: "name", column: "Name", direction: "both" },
  { fieldId: "phone", column: "Phone", direction: "both" },
];

function merge(
  here: Record<string, unknown>,
  there: Record<string, unknown>,
  agreed: Agreed = {},
  { pairs = both, prefer = "there" as "here" | "there" } = {},
) {
  const { toHere, toThere, conflicts } = mergeRecord({
    pairs,
    prefer,
    agreed,
    here,
    there,
    asStored: (_, value) => value,
  });
  return { toHere, toThere, conflicts };
}
const nothing = { toHere: {}, toThere: {}, conflicts: [] };
const agreedOn = (here: Record<string, unknown>, there: Record<string, unknown>) =>
  agreedAfter(both, {}, { here, there }, { here: {}, there: {} }, new Set());

describe("mergeRecord", () => {
  const was = agreedOn({ name: "Ada", phone: "1" }, { Name: "Ada", Phone: "1" });

  it("carries each side's change to the other, in one record", () => {
    expect(merge({ name: "Ada L.", phone: "1" }, { Name: "Ada", Phone: "2" }, was)).toEqual({
      toHere: { phone: "2" },
      toThere: { Name: "Ada L." },
      conflicts: [],
    });
  });

  it("carries an emptied value as an emptied value", () => {
    expect(merge({ name: "Ada" }, { Name: "Ada", Phone: "1" }, was).toThere).toEqual({
      Phone: null,
    });
    expect(merge({ name: "Ada", phone: "1" }, { Name: "Ada" }, was).toHere).toEqual({
      phone: null,
    });
  });

  it("lets the preferred side stand where both changed", () => {
    const here = { name: "Ada L.", phone: "1" };
    const there = { Name: "Ada K.", Phone: "1" };
    expect(merge(here, there, was)).toEqual({
      toHere: { name: "Ada K." },
      toThere: {},
      conflicts: ["name"],
    });
    expect(merge(here, there, was, { prefer: "here" }).toThere).toEqual({ Name: "Ada L." });
  });

  it("is no conflict when both made the same change", () => {
    expect(merge({ name: "B", phone: "1" }, { Name: "B", Phone: "1" }, was)).toEqual(nothing);
  });

  it("does nothing, for ever, about a service that stores a value its own way", () => {
    const rounded = agreedOn({ name: "1.005" }, { Name: "1.01" });
    expect(merge({ name: "1.005" }, { Name: "1.01" }, rounded)).toEqual(nothing);
  });

  it("fills blanks when two records meet, and never empties one", () => {
    expect(merge({ name: "Ada" }, { Phone: "2" })).toEqual({
      toHere: { phone: "2" },
      toThere: { Name: "Ada" },
      conflicts: [],
    });
    const oneWay = (direction: "in" | "out") => ({
      pairs: both.map((pair) => ({ ...pair, direction })),
    });
    expect(merge({ name: "Ada" }, {}, {}, oneWay("in"))).toEqual(nothing);
    expect(merge({}, { Name: "Ada" }, {}, oneWay("out"))).toEqual(nothing);
  });

  it("keeps to a field's direction", () => {
    const here = { name: "Ada L.", phone: "1" };
    const there = { Name: "Ada", Phone: "2" };
    const only = (direction: "in" | "out") =>
      merge(here, there, was, { pairs: both.map((pair) => ({ ...pair, direction })) });
    expect(only("in")).toEqual({ toHere: { phone: "2" }, toThere: {}, conflicts: [] });
    expect(only("out")).toEqual({ toHere: {}, toThere: { Name: "Ada L." }, conflicts: [] });
  });

  it("takes an unticked box and a missing one for the same thing", () => {
    expect(merge({ name: false }, {})).toEqual(nothing);
  });
});

describe("what is remembered", () => {
  it("does not take an edit the run never looked at for agreed", () => {
    // Read as "1"; while Name was being sent, somebody made Phone "2".
    const read = { here: { name: "B", phone: "1" }, there: { Name: "A", Phone: "1" } };
    const after = agreedAfter(both, {}, read, { here: {}, there: { Name: "B" } }, new Set());
    expect(merge(read.here, { Name: "B", Phone: "2" }, after).toHere).toEqual({ phone: "2" });
  });

  it("tries a refused field again", () => {
    const was = agreedOn({ name: "A" }, { Name: "A" });
    const read = { here: { name: "B" }, there: { Name: "A" } };
    const after = agreedAfter(both, was, read, { here: {}, there: {} }, new Set(["name"]));
    expect(merge(read.here, read.there, after).toThere).toEqual({ Name: "B" });
  });

  it("brings over a default the new record's own side filled in", () => {
    const here = { name: "A", phone: "none yet" };
    const agreed = agreedOfNew(both, here, { Name: "A" }, "here");
    expect(merge(here, { Name: "A" }, agreed).toThere).toEqual({ Phone: "none yet" });
  });
});

describe("meet", () => {
  const key = (record: { k: string }) => record.k;
  const free = { here: new Set<string>(), there: new Set<string>() };

  it("pairs by value, and leaves out what it cannot tell apart", () => {
    const result = meet(
      [{ k: "a" }, { k: "b" }, { k: "twice" }, { k: "twice" }, { k: "" }],
      [{ k: "a" }, { k: "c" }, { k: "twice" }, { k: "" }],
      key,
      key,
      free,
    );
    expect(result.pairs).toEqual([{ here: { k: "a" }, there: { k: "a" } }]);
    expect(result.onlyHere).toEqual([{ k: "b" }]);
    // One of theirs without a value can come in: its link is written with it.
    expect(result.onlyThere.map(key).sort()).toEqual(["", "c"]);
    expect(result.unclear).toBe(4);
  });

  it("does not add a second record with a linked one's value", () => {
    const result = meet([{ k: "a" }], [], key, key, { ...free, there: new Set(["a"]) });
    expect(result).toMatchObject({ onlyHere: [], unclear: 1 });
  });
});

describe("columnError", () => {
  it("stops on a column that is gone or cannot be written", () => {
    const columns = [
      { name: "Name", writable: true },
      { name: "Phone", writable: false },
    ];
    const one = (direction: "both" | "in" | "out") => [
      { fieldId: "phone", column: "Phone", direction },
    ];
    expect(columnError(both, columns.slice(0, 1))).toMatch(/no column "Phone"/);
    expect(columnError(one("both"), columns)).toMatch(/only be brought in/);
    expect(columnError(one("in"), columns)).toBeNull();
    const companies = [{ name: "Phone", writable: true, links: { objectType: "companies" } }];
    expect(columnError(one("both"), companies)).toMatch(/needs a field that links/);
    expect(columnError(one("both"), companies, new Set(["phone"]))).toBeNull();
    expect(columnError(one("in"), columns, new Set(["phone"]))).toMatch(/does not hold links/);
  });
});

describe("the setting", () => {
  const fields = [
    { id: "email", name: "Email", kind: "email" },
    { id: "boss", name: "Boss", kind: "objectselect" },
    { id: "photo", name: "Photo", kind: "images" },
    { id: "total", name: "Total", kind: "calculation" },
  ];
  const pair = (fieldId: string, direction = "both", column = fieldId) => ({
    fieldId,
    column,
    direction,
  });
  const check = (pairs: unknown[], supported = true) =>
    twoWayError(
      { matchFieldId: "email", twoWay: { prefer: "there", fields: pairs } },
      fields,
      supported,
    );

  it("takes only what can work", () => {
    expect(check([pair("email"), pair("total", "out")])).toBeNull();
    expect(check([pair("email")], false)).toMatch(/only be read/);
    expect(check([pair("email"), pair("boss")])).toBeNull();
    expect(check([pair("email"), pair("photo")])).toMatch(/Photo/);
    expect(check([pair("email"), pair("total", "both")])).toMatch(/Total/);
    expect(check([pair("email"), pair("total", "out", "email")])).toMatch(/column/);
    expect(check([pair("email", "in")])).toMatch(/matched/);
    expect(check([])).not.toBeNull();
  });

  it("names only kinds that exist", () => {
    const kinds = new Set(registry.listFieldTypes().map((type) => type.kind));
    expect([...SENDABLE].filter((kind) => !kinds.has(kind))).toEqual([]);
  });
});
