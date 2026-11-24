import { describe, expect, it } from "vitest";
import { crossSchemaStatements, readSchemasTolerantly, schemaForWorkspace } from "./routing";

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

describe("readSchemasTolerantly", () => {
  const WS = (n: number) => `ws_${String(n).padStart(26, "0")}`;
  const select = (from: string) => `SELECT id FROM ${from} WHERE open`;
  const schemas = Array.from({ length: 250 }, (_, index) => WS(index));

  /**
   * A database in which one schema's table is not in the shape the others
   * are: any statement that touches it fails, as a UNION does when one of its
   * members has a column of another type. Each schema holds one row, its own
   * name, so what comes back says whose rows were read.
   */
  function database(broken: string | null) {
    const statements: string[] = [];
    const run = async (statement: string) => {
      statements.push(statement);
      if (broken && statement.includes(`"${broken}"`)) {
        throw new Error("UNION types text and uuid cannot be matched");
      }
      return [...statement.matchAll(/"(ws_[a-z0-9]+)"\."applications"/g)].map((match) => ({
        id: match[1],
      }));
    };
    return { run, statements };
  }

  it("reads every schema in a few statements when nothing is wrong", async () => {
    const { run, statements } = database(null);
    const rows = await readSchemasTolerantly(run, schemas, "applications", select);
    expect(rows.map((row) => row.id)).toEqual(schemas);
    expect(statements).toHaveLength(3);
  });

  it("leaves out the one schema that cannot be read, and nobody else", async () => {
    const { run, statements } = database(WS(120));
    const rows = await readSchemasTolerantly(run, schemas, "applications", select);
    expect(rows.map((row) => row.id)).toEqual(schemas.filter((schema) => schema !== WS(120)));
    // Two batches as usual; the third tried whole, then a schema at a time.
    expect(statements).toHaveLength(2 + 1 + 100);
  });

  it("is nothing for no workspaces", async () => {
    const { run, statements } = database(null);
    expect(await readSchemasTolerantly(run, [], "applications", select)).toEqual([]);
    expect(statements).toEqual([]);
  });

  // B118 — a caller that acts on what it reads has to be told who was left
  // out: for a schedule scan, that is a run that did not happen.
  it("says which schema it left out, to a caller that asks", async () => {
    const { run } = database(WS(120));
    const unreadable: string[] = [];
    await readSchemasTolerantly(run, schemas, "applications", select, 100, (schema) =>
      unreadable.push(schema),
    );
    expect(unreadable).toEqual([WS(120)]);
  });

  it("says nothing when every schema was read", async () => {
    const { run } = database(null);
    const unreadable: string[] = [];
    await readSchemasTolerantly(run, schemas, "applications", select, 100, (schema) =>
      unreadable.push(schema),
    );
    expect(unreadable).toEqual([]);
  });
});
