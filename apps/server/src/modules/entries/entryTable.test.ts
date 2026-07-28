import { getTableName } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it } from "vitest";
import { entryTableFor, forgetEntryTable } from "./entryTable";

const TYPE = "typ_01kym9wg83ewntrgwz5vhydrfz";
const OTHER = "typ_01kyn5ry9gf8q9aq6vw457tc7d";

beforeEach(() => forgetEntryTable());

describe("the per-type entry table", () => {
  it("is named after its type", () => {
    expect(getTableName(entryTableFor(TYPE))).toBe(`ent_${TYPE}`);
  });

  it("is the same object on every call, so a list request builds one", () => {
    // `pgTable` builds column objects and a symbol-keyed descriptor. Resolving
    // one per row would rebuild it hundreds of times for a value that depends
    // only on the type id.
    expect(entryTableFor(TYPE)).toBe(entryTableFor(TYPE));
    expect(entryTableFor(TYPE)).not.toBe(entryTableFor(OTHER));
  });

  it("emits an UNQUALIFIED name, so search_path picks the workspace", () => {
    // A table object naming a schema would have to be built per workspace as
    // well as per type, and would reintroduce the cross-workspace leak the
    // connection-keyed pool exists to prevent (#148).
    const sql = new PgDialect().sqlToQuery(entryTableFor(TYPE).id.getSQL()).sql;
    expect(sql).not.toContain('"public"');
    expect(sql).toContain(`ent_${TYPE}`);
  });

  it("has no type_id column", () => {
    // It discriminated rows that now live in separate tables. Its absence is
    // load-bearing: a query still filtering by it fails to compile rather than
    // silently matching the whole table.
    expect(Object.keys(entryTableFor(TYPE))).not.toContain("typeId");
  });

  it("keeps the rest of the row shape identical to the shared table", () => {
    // What lets the data path move over without touching the row shape.
    const columns = Object.keys(entryTableFor(TYPE));
    for (const expected of [
      "id",
      "workspaceId",
      "appId",
      "parentId",
      "data",
      "i18n",
      "createdBy",
      "updatedBy",
      "createdAt",
      "updatedAt",
    ]) {
      expect(columns, expected).toContain(expected);
    }
  });

  it("refuses a type id it cannot safely name", () => {
    expect(() => entryTableFor("entries")).toThrow(/refusing to build a table name/);
  });
});
