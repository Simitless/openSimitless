import { describe, expect, it } from "vitest";
import {
  copiesInto,
  fieldsOfBlock,
  moveBlock,
  type RecordBlock,
  readLayout,
  relationsTo,
  startingValues,
  suggestLayout,
} from "./recordLayout";

const node = (
  id: string,
  parentId: string | null,
  kind: string,
  config: Record<string, unknown> = {},
) => ({ id, parentId, kind, name: id, config });

const nodes = [
  node("co", null, "object"),
  node("co_name", "co", "text"),
  node("co_due", "co", "calculation"),
  node("co_city", "co", "text"),
  node("lines", "co", "object"),
  node("de", null, "object"),
  node("de_name", "de", "text"),
  node("de_co", "de", "objectselect", { targetTypeId: "co" }),
  node("de_stage", "de", "buttonselect"),
  node("pe", null, "object"),
  node("pe_cos", "pe", "multiselect", { targetTypeId: "co" }),
  node("pe_boss", "pe", "objectselect", { targetTypeId: "pe" }),
];
const kinds = (stored: unknown) => readLayout(stored, "co", nodes)?.blocks.map((b) => b.kind);

describe("readLayout", () => {
  it("is null when nobody arranged anything", () => {
    expect(readLayout(undefined, "co", nodes)).toBeNull();
    expect(readLayout({ columns: ["wide"] }, "co", nodes)).toBeNull();
    expect(readLayout("wide", "co", nodes)).toBeNull();
  });

  it("puts a block whose column is gone in the last there is", () => {
    const layout = readLayout(
      { columns: ["narrow", "huge"], blocks: [{ kind: "fields", column: 3 }, { kind: "links" }] },
      "co",
      nodes,
    );
    expect(layout).toEqual({
      columns: ["narrow"],
      blocks: [
        { kind: "fields", column: 1 },
        { kind: "links", column: 1 },
      ],
    });
  });

  it("drops what it cannot show, and keeps the rest", () => {
    expect(
      kinds({
        blocks: [
          null,
          { kind: "weather" },
          { kind: "numbers", fieldIds: ["gone"] },
          { kind: "numbers", fieldIds: ["co_due", "gone"] },
          // Its one field was deleted: not the same as naming none.
          { kind: "fields", fieldIds: ["gone"] },
          { kind: "fields" },
          { kind: "nested", typeId: "de" },
          { kind: "nested", typeId: "lines" },
          { kind: "related", typeId: "de", fieldId: "de_name" },
          { kind: "related", typeId: "pe", fieldId: "pe_boss" },
          { kind: "related", typeId: "de", fieldId: "de_co", fieldIds: ["gone"] },
        ],
      }),
    ).toEqual(["numbers", "fields", "nested", "related"]);
  });
});

it("finds the fields that point at a table, whatever the kind of link", () => {
  expect(relationsTo("co", nodes).map(({ field }) => field.id)).toEqual(["de_co", "pe_cos"]);
});

it("gives a block without fields those no other block names", () => {
  const layout = suggestLayout("co", nodes);
  const own = nodes.filter((one) => one.parentId === "co" && one.kind !== "object");
  const rest = layout.blocks.find((block) => block.kind === "fields") as RecordBlock;
  expect(fieldsOfBlock(rest, layout, own).map((field) => field.id)).toEqual(["co_name", "co_city"]);
  // What is suggested is something that can be read back whole.
  expect(readLayout(layout, "co", nodes)).toEqual(layout);
});

describe("startingValues", () => {
  const block: RecordBlock = { kind: "related", column: 1, typeId: "de", fieldId: "de_co" };
  it("links the new record, in the shape its field keeps", () => {
    expect(startingValues(block, "e1", nodes)).toEqual({ de_co: "e1" });
    expect(startingValues({ ...block, fieldId: "pe_cos" }, "e1", nodes)).toEqual({
      pe_cos: ["e1"],
    });
  });
  it("starts it where the list it was added to will show it", () => {
    const conditions = [
      { fieldId: "de_stage", op: "eq", value: "New" },
      { fieldId: "de_name", op: "eq", value: "x" },
      { fieldId: "de_stage", op: "neq", value: "Lost" },
    ];
    expect(startingValues({ ...block, filter: { match: "all", conditions } }, "e1", nodes)).toEqual(
      { de_co: "e1", de_stage: "New" },
    );
    expect(startingValues({ ...block, filter: { match: "any", conditions } }, "e1", nodes)).toEqual(
      { de_co: "e1" },
    );
  });
  it("takes from the record what the block copies, and only what is there", () => {
    const copies = { de_name: "co_name", de_stage: "co_city", de_co: "co_name" };
    expect(startingValues({ ...block, copies }, "e1", nodes, { co_name: "Ada" })).toEqual({
      de_name: "Ada",
      de_co: "e1",
    });
  });
});

it("copies between fields of the same sort, and drops the rest", () => {
  const read = (copies: unknown) =>
    readLayout(
      { columns: ["wide"], blocks: [{ kind: "related", typeId: "de", fieldId: "de_co", copies }] },
      "co",
      nodes,
    )?.blocks[0]?.copies;
  expect(read({ de_name: "co_name", de_stage: "co_name", gone: "co_name" })).toEqual({
    de_name: "co_name",
  });
  expect(read({ de_name: "de_name" })).toBeUndefined();
  const [toCompany, toPerson] = [nodes[7], nodes[11]] as const;
  expect(toCompany && toPerson && copiesInto(toPerson, toCompany)).toBe(false);
});

it("moves a block past the next one in its own column", () => {
  const blocks: RecordBlock[] = [
    { kind: "fields", column: 1 },
    { kind: "timeline", column: 2 },
    { kind: "comments", column: 1 },
  ];
  expect(moveBlock(blocks, 0, 1).map((block) => block.kind)).toEqual([
    "comments",
    "timeline",
    "fields",
  ]);
  expect(moveBlock(blocks, 1, 1)).toBe(blocks);
});
