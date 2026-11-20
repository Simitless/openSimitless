import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { registry } from "../plugins";
import {
  convertLegacyApp,
  convertValue,
  LEGACY_FIELD_KINDS,
  LEGACY_TABLE_KINDS,
  type LegacyExport,
  type LegacyRecord,
  readLegacyExport,
  withRefusedValues,
  legacyDefault,
  legacyWidth,
} from "./legacyImport";

/**
 * A small but structurally complete v1 export: a table displaying as cards,
 * two fields, a sub-table with its own field, and one record in each — which
 * is the shape every interesting question here is asked of.
 */
const structure: LegacyExport = {
  application: { _id: "app1", name: "Chorale", desc: "The village choir", datatypes: ["tMembers"] },
  types: [
    { _id: "tMembers", as: "cards", name: "Members", sub: ["fName", "fJoined", "tDues"], order: 0 },
    { _id: "fName", as: "text", name: "Name", req: true, prts: ["tMembers"], order: 1 },
    { _id: "fJoined", as: "date", name: "Joined", prts: ["tMembers"], order: 2 },
    { _id: "tDues", as: "table", name: "Dues", sub: ["fAmount"], prts: ["tMembers"], order: 3 },
    { _id: "fAmount", as: "money", name: "Amount", prts: ["tDues"], order: 1 },
  ],
};

const records: Record<string, LegacyRecord[]> = {
  tMembers: [
    {
      _id: "r1",
      fName: "Ada",
      fJoined: "2019-03-04T00:00:00.000Z",
      tDues: ["d1"],
      on: "2019-03-04T10:00:00.000Z",
      appId: "app1",
      typeId: "tMembers",
    },
  ],
  tDues: [{ _id: "d1", fAmount: 42 }],
};

describe("converting a v1 export", () => {
  it("turns legacy types into our tree, tables and fields alike", () => {
    const { definition, report } = convertLegacyApp(structure, records);
    expect(definition.name).toBe("Chorale");
    expect(definition.types).toHaveLength(5);
    const members = definition.types.find((node) => node.id === "tMembers");
    expect(members?.kind, "a legacy display kind is a table, not a field kind").toBe("object");
    expect(members?.parentId).toBeNull();
    expect(definition.types.find((node) => node.id === "fName")?.parentId).toBe("tMembers");
    expect(definition.types.find((node) => node.id === "fName")?.kind).toBe("text");
    // The sub-table is a table inside a table, and its parent comes from the
    // parent's `sub` rather than the child's `prts`.
    expect(definition.types.find((node) => node.id === "tDues")?.parentId).toBe("tMembers");
    expect(report.tables).toBe(2);
    expect(report.fields).toBe(3);
  });

  it("moves a table's display kind onto a default perspective", () => {
    const { definition } = convertLegacyApp(structure, records);
    expect(definition.perspectives).toHaveLength(1);
    const [perspective] = definition.perspectives as Record<string, unknown>[];
    expect(perspective?.typeId).toBe("tMembers");
    expect(perspective?.viewKind).toBe("cards");
    expect(perspective?.isDefault).toBe(true);
    // `tDues` displayed as a table, which is already our default — a
    // perspective saying so would be one more row that changes nothing.
    expect(
      (definition.perspectives as Record<string, unknown>[]).some((row) => row.typeId === "tDues"),
    ).toBe(false);
  });

  it("turns the parent link round, and drops the array that expressed it", () => {
    const { entries } = convertLegacyApp(structure, records);
    const member = entries.find((entry) => entry.id === "r1");
    const due = entries.find((entry) => entry.id === "d1");
    expect(member?.parentId).toBeNull();
    expect(due?.parentId, "legacy put the ids on the parent; we put a link on the child").toBe(
      "r1",
    );
    expect(
      Object.keys(member?.data ?? {}),
      "the sub-table id list is not a value of any field here",
    ).toEqual(["fName", "fJoined"]);
  });

  it("keeps a record's own dates and coerces values to what each kind accepts", () => {
    const { entries } = convertLegacyApp(structure, records);
    const member = entries.find((entry) => entry.id === "r1");
    expect(member?.data.fName).toBe("Ada");
    expect(member?.data.fJoined, "a date is a calendar day, not an instant").toBe("2019-03-04");
    expect(member?.createdAt).toBe("2019-03-04T10:00:00.000Z");
    expect(entries.find((entry) => entry.id === "d1")?.data.fAmount).toBe(42);
  });

  it("counts what it could not bring, rather than dropping it quietly", () => {
    const withGaps: LegacyExport = {
      ...structure,
      types: [
        ...(structure.types ?? []),
        { _id: "fPhoto", as: "image", name: "Photo", prts: ["tMembers"] },
        { _id: "fOwner", as: "userselect", name: "Owner", prts: ["tMembers"] },
        { _id: "fFriend", as: "objectselect", name: "Friend", prts: ["tMembers"] },
      ],
    };
    const { entries, report } = convertLegacyApp(withGaps, {
      ...records,
      tMembers: [
        {
          ...(records.tMembers?.[0] as LegacyRecord),
          fPhoto: { key: "abc", name: "ada.jpg" },
          fOwner: "legacyUser42",
          fFriend: "r-not-in-this-export",
        },
      ],
    });
    const member = entries.find((entry) => entry.id === "r1");
    expect(member?.data.fPhoto).toBeUndefined();
    expect(member?.data.fOwner).toBeUndefined();
    expect(
      member?.data.fFriend,
      "a link to a record nobody imported points at nothing",
    ).toBeUndefined();
    const kinds = report.skipped.map((skip) => skip.kind);
    expect(kinds).toContain("file-values");
    expect(kinds).toContain("user-references");
    expect(kinds).toContain("dangling-relations");
    for (const skip of report.skipped) expect(skip.count).toBeGreaterThan(0);
  });

  it("keeps a relation that does point at an imported record", () => {
    const withFriend: LegacyExport = {
      ...structure,
      types: [
        ...(structure.types ?? []),
        { _id: "fFriend", as: "objectselect", name: "Friend", prts: ["tMembers"] },
      ],
    };
    const { entries, report } = convertLegacyApp(withFriend, {
      tMembers: [
        { _id: "r1", fName: "Ada", fFriend: "r2" },
        { _id: "r2", fName: "Grace" },
      ],
    });
    expect(entries.find((entry) => entry.id === "r1")?.data.fFriend).toBe("r2");
    expect(report.skipped.some((skip) => skip.kind === "dangling-relations")).toBe(false);
  });

  it("reports records for a table the structure never described", () => {
    const { entries, report } = convertLegacyApp(structure, { tGhost: [{ _id: "g1" }] });
    expect(entries.some((entry) => entry.typeId === "tGhost")).toBe(false);
    expect(report.skipped.find((skip) => skip.kind === "unknown-table")?.count).toBe(1);
  });

  it("survives a structure-only export (no data/ in the zip)", () => {
    const { entries, report } = convertLegacyApp(structure);
    expect(entries).toHaveLength(0);
    expect(report.tables).toBe(2);
    expect(report.records).toBe(0);
  });
});

describe("select options", () => {
  const withSelects = (as: string): LegacyExport => ({
    application: { _id: "app1", name: "Stock" },
    types: [
      { _id: "t", as: "table", name: "Items", sub: ["f"] },
      {
        _id: "f",
        as,
        name: "Stage",
        prts: ["t"],
        values: ["new", "done"],
        labels: ["Nouveau", "Terminé"],
        colors: ["#ff0000", "#00ff00"],
      },
    ],
  });

  it("keeps the label beside the value on the kinds that hold both", () => {
    const { definition, report } = convertLegacyApp(withSelects("namedselect"));
    const field = definition.types.find((node) => node.id === "f");
    expect(field?.config.options).toEqual(["new | Nouveau", "done | Terminé"]);
    expect(report.skipped.some((skip) => skip.kind === "option-labels")).toBe(false);
  });

  it("says so when a kind cannot hold the label apart from the value", () => {
    const { definition, report } = convertLegacyApp(withSelects("dropdownselect"));
    const field = definition.types.find((node) => node.id === "f");
    expect(field?.config.options, "the stored value is what records hold").toEqual(["new", "done"]);
    expect(report.skipped.find((skip) => skip.kind === "option-labels")?.count).toBe(2);
  });

  it("keys option colours by the stored value", () => {
    const { definition } = convertLegacyApp(withSelects("dropdownselect"));
    expect(definition.types.find((node) => node.id === "f")?.config.optionColors).toEqual({
      new: "#ff0000",
      done: "#00ff00",
    });
  });
});

describe("value coercion", () => {
  it.each([
    ["number", "12", 12],
    ["money", 12.5, 12.5],
    ["checkbox", "true", true],
    ["checkbox", 0, false],
    ["date", "2019-03-04T23:30:00.000Z", "2019-03-04"],
    ["datetime", "2019-03-04T23:30:00Z", "2019-03-04T23:30:00.000Z"],
    ["duration", 3600, 3600],
    ["tags", ["a", "", "b"], ["a", "b"]],
    ["text", "", undefined],
    ["number", "not a number", undefined],
    // v1 stored it as a number; ours is a string identifier.
    ["identicode", 12, "12"],
    ["url", "www.example.org", "https://www.example.org"],
    ["url", "https://example.org/a", "https://example.org/a"],
    // Left alone, for the plugin to refuse — never laundered into https://.
    ["url", "javascript:alert(1)", "javascript:alert(1)"],
  ])("%s: %j → %j", (kind, input, expected) => {
    expect(convertValue(kind as string, input)).toEqual(expected);
  });

  it("counts values the plugins refused into the line a person already reads", () => {
    const report = {
      tables: 1,
      fields: 1,
      records: 1,
      skipped: [
        {
          kind: "unreadable-values",
          detail: "values a field could not accept were left empty",
          count: 2,
        },
        { kind: "file-values", detail: "attachments", count: 5 },
      ],
    };
    expect(withRefusedValues(report, 0)).toBe(report);
    const merged = withRefusedValues(report, 4);
    expect(merged.skipped).toEqual([
      {
        kind: "unreadable-values",
        detail: "values a field could not accept were left empty",
        count: 6,
      },
      { kind: "file-values", detail: "attachments", count: 5 },
    ]);
    // Not mutated: the caller's report is the converter's, and may be read again.
    expect(report.skipped[0]?.count).toBe(2);
  });

  it("reads a Mongo extended-JSON date, which some export paths produce", () => {
    expect(convertValue("date", { $date: "2019-03-04T00:00:00.000Z" })).toBe("2019-03-04");
    expect(convertValue("datetime", { $date: 1551657600000 })).toBe("2019-03-04T00:00:00.000Z");
  });

  it("refuses a half-written span rather than storing an unreadable one", () => {
    expect(convertValue("startend", { start: "2019-03-04T09:00:00Z" })).toBeUndefined();
    expect(
      convertValue("startend", { start: "2019-03-04T09:00:00Z", end: "2019-03-04T10:00:00Z" }),
    ).toEqual({ start: "2019-03-04T09:00:00.000Z", end: "2019-03-04T10:00:00.000Z" });
  });
});

describe("the identity this importer rests on", () => {
  it("every live v1 field code is a kind this build registers", () => {
    const missing = LEGACY_FIELD_KINDS.filter((kind) => !registry.getFieldType(kind));
    expect(missing, "a v1 column with no kind here would import as nothing").toEqual([]);
  });

  it("covers all 23 v1 table kinds", () => {
    // `tools/systemfields.js`: `type: 'object'` and `isArray`. A kind absent
    // here imports as a field, which is how a whole table would go missing.
    expect(Object.keys(LEGACY_TABLE_KINDS)).toHaveLength(23);
  });
});

describe("reading the archive", () => {
  const structureJson = JSON.stringify(structure);

  it("finds structure.json and every data file", () => {
    const zip = zipSync({
      "structure.json": strToU8(structureJson),
      "data/tMembers.json": strToU8(JSON.stringify([{ _id: "r1", fName: "Ada" }])),
      "data/tDues.json": strToU8(JSON.stringify([{ _id: "d1", fAmount: 42 }])),
    });
    const read = readLegacyExport(zip);
    expect(read?.structure.application.name).toBe("Chorale");
    expect(Object.keys(read?.records ?? {}).sort()).toEqual(["tDues", "tMembers"]);
  });

  it("survives the wrapper folder a right-click 'compress' adds", () => {
    // Matched by tail, not by exact path: refusing somebody's own export
    // because their zip tool nested it would be a wrong answer to a question
    // they cannot see.
    const zip = zipSync({
      "chorale/structure.json": strToU8(structureJson),
      "chorale/data/tMembers.json": strToU8(JSON.stringify([{ _id: "r1" }])),
    });
    const read = readLegacyExport(zip);
    expect(read?.structure.application.name).toBe("Chorale");
    expect(read?.records.tMembers).toHaveLength(1);
  });

  it("takes a bare structure.json, for somebody who unzipped it to look", () => {
    const read = readLegacyExport(new TextEncoder().encode(structureJson));
    expect(read?.structure.types).toHaveLength(5);
    expect(read?.records).toEqual({});
  });

  it("refuses an archive with no structure.json rather than importing nothing", () => {
    const zip = zipSync({ "notes.txt": strToU8("hello") });
    expect(readLegacyExport(zip)).toBeNull();
  });

  it("ignores files/ — the attachments are a P2, not a silent half-import", () => {
    const zip = zipSync({
      "structure.json": strToU8(structureJson),
      "files/types/tMembers/ada.jpg": strToU8("not really a jpeg"),
    });
    expect(Object.keys(readLegacyExport(zip)?.records ?? {})).toEqual([]);
  });
});

describe("legacyWidth", () => {
  it("rounds twelfths of a row to a third, a half or the whole of it", () => {
    expect([1, 3, 4].map(legacyWidth)).toEqual(["third", "third", "third"]);
    expect([5, 6, 8].map(legacyWidth)).toEqual(["half", "half", "half"]);
    expect([9, 12].map(legacyWidth)).toEqual(["full", "full"]);
  });

  it("is nothing for a field whose width was never forced", () => {
    for (const value of [undefined, null, 0, 13, 6.5, "6"]) expect(legacyWidth(value)).toBeNull();
  });
});

describe("legacyDefault", () => {
  it("carries the words v1 resolved when a record was made", () => {
    expect(legacyDefault("date", "today")).toBe("today");
    expect(legacyDefault("date", "tomorrow")).toBe("tomorrow");
    // On a field that holds a moment, v1's "today" meant this moment.
    expect(legacyDefault("datetime", "today")).toBe("now");
    expect(legacyDefault("datetime", "yesterday")).toBe("yesterday");
    expect(legacyDefault("userselect", "current")).toBe("current");
    // A period, like a date & time: v1's "today" was half an hour from now.
    // It was also written onto a new period field, so most arrive with it.
    expect(legacyDefault("startend", "today")).toBe("now");
    expect(legacyDefault("startend", "yesterday")).toBe("yesterday");
    expect(legacyDefault("startend", "tomorrow")).toBe("tomorrow");
  });

  it("converts a fixed date as a stored value would be", () => {
    expect(legacyDefault("date", "2019-03-04T00:00:00.000Z")).toBe("2019-03-04");
  });

  it("drops what cannot be a default here", () => {
    // Another database's account.
    expect(legacyDefault("userselect", "kX9aQm2PzL4tRw8Yc")).toBeUndefined();
    // Not a period, and not one of the words for one.
    expect(legacyDefault("startend", "soon")).toBeUndefined();
    expect(legacyDefault("date", "soon")).toBeUndefined();
    expect(legacyDefault("text", "")).toBeUndefined();
  });

  it("leaves every other kind's default as it was", () => {
    expect(legacyDefault("text", "today")).toBe("today");
    expect(legacyDefault("number", 4)).toBe(4);
  });
});
