import { describe, expect, it } from "vitest";
import { crossSchemaStatements, schemaForWorkspace } from "./routing";

/**
 * The schema name is interpolated into DDL (`CREATE SCHEMA`, `DROP SCHEMA …
 * CASCADE`), so it is the one value in the routing layer where a bad input is
 * not merely a failed query.
 */
describe("schemaForWorkspace", () => {
  it("uses the workspace id verbatim", () => {
    expect(schemaForWorkspace("ws_01kym9wg83ewntrgwz5vhydrfz")).toBe(
      "ws_01kym9wg83ewntrgwz5vhydrfz",
    );
  });

  it("refuses anything that is not a workspace TypeID", () => {
    // Not defence against a user — nothing here comes from a request — but the
    // result reaches DDL, so it is checked rather than assumed.
    for (const bad of [
      "",
      "public",
      "usr_01kym9wg83ewntrgwz5vhydrfz", // the right shape, the wrong entity
      'ws_x"; DROP SCHEMA public CASCADE; --',
      "ws_UPPER",
      "ws_has_underscore",
      `ws_${"x".repeat(80)}`,
    ]) {
      expect(() => schemaForWorkspace(bad), bad).toThrow(/refusing to build a schema name/);
    }
  });
});

describe("crossSchemaStatements", () => {
  const WS = (n: number) => `ws_${String(n).padStart(26, "0")}`;
  const select = (from: string) => `SELECT id FROM ${from} WHERE open`;

  it("reads one table across schemas with a single statement", () => {
    expect(crossSchemaStatements([WS(1), WS(2)], "applications", select)).toEqual([
      `SELECT id FROM "${WS(1)}"."applications" WHERE open UNION ALL ` +
        `SELECT id FROM "${WS(2)}"."applications" WHERE open`,
    ]);
  });

  it("batches, so a thousand tenants is ten statements and not one enormous one", () => {
    const schemas = Array.from({ length: 1000 }, (_, index) => WS(index));
    const statements = crossSchemaStatements(schemas, "applications", select);
    expect(statements).toHaveLength(10);
    expect(statements[0]?.split(" UNION ALL ")).toHaveLength(100);
  });

  it("is nothing at all for no workspaces, rather than an empty statement", () => {
    expect(crossSchemaStatements([], "applications", select)).toEqual([]);
  });

  it("refuses a schema or a table that is not a plain identifier", () => {
    // Both are interpolated into SQL, so both are checked rather than trusted.
    expect(() =>
      crossSchemaStatements(['ws_1"; DROP TABLE x; --'], "applications", select),
    ).toThrow();
    expect(() => crossSchemaStatements([WS(1)], 'applications"; --', select)).toThrow();
  });
});
