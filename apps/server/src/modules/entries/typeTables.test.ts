import { describe, expect, it } from "vitest";
import {
  createTypeTableStatements,
  historyTableNameForType,
  MAX_RELATIONS_PER_WORKSPACE_SCHEMA,
  RELATIONS_PER_TYPE,
  tableNameForType,
} from "./typeTables";

describe("type table names", () => {
  it("derives the name from the type id", () => {
    // Derived, never stored: no mapping table to keep in step, and no way for
    // a name and a type to drift apart.
    expect(tableNameForType("typ_01kym9wg83ewntrgwz5vhydrfz")).toBe(
      "ent_typ_01kym9wg83ewntrgwz5vhydrfz",
    );
    expect(historyTableNameForType("typ_01kym9wg83ewntrgwz5vhydrfz")).toBe(
      "hst_typ_01kym9wg83ewntrgwz5vhydrfz",
    );
  });

  it("stays inside Postgres's identifier limit", () => {
    // 63 bytes, and a longer name is silently TRUNCATED rather than rejected —
    // which would collide two types onto one table.
    expect(tableNameForType(`typ_${"a".repeat(50)}`).length).toBeLessThanOrEqual(63);
  });

  it("refuses anything that is not a type id", () => {
    // The result goes straight into DDL.
    for (const bad of [
      "",
      "entries",
      "ws_01kym9wg83ewntrgwz5vhydrfz", // right shape, wrong entity
      'typ_x"; DROP TABLE entries; --',
      "typ_UPPER",
      "typ_has_underscore",
      `typ_${"x".repeat(80)}`,
    ]) {
      expect(() => tableNameForType(bad), bad).toThrow(/refusing to build a table name/);
    }
  });
});

describe("the relation ceiling", () => {
  it("is the figure §10 Q4 settled on", () => {
    // Headroom rather than a measured cliff: §3B showed DROP SCHEMA CASCADE
    // already exceeds max_locks_per_transaction around 5,000 relations, and
    // §10 leaves "what actually breaks first" open. Checking it here turns the
    // limit into a clear refusal instead of a confusing DDL error later.
    expect(MAX_RELATIONS_PER_WORKSPACE_SCHEMA).toBe(10_000);
  });

  it("charges a type for every relation it creates, TOAST included", () => {
    // The five this DDL names, plus the primary-key index Postgres builds for
    // the PRIMARY KEY clause, plus the TOAST table and its index that any
    // jsonb/tsvector column brings. Measured on Postgres 16: ten types created
    // by createTypeTable produce 50 relations in the schema and 20 in
    // pg_toast — seven each, which is what the lock manager charges when the
    // schema is dropped (see dropWorkspaceSchema).
    const statements = createTypeTableStatements("ws_x", "typ_01kym9wg83ewntrgwz5vhydrfz");
    const named = statements.length; // CREATE TABLE + three CREATE INDEX
    expect(named).toBe(4);
    expect(RELATIONS_PER_TYPE).toBe(named + 3);
  });

  it("leaves room for well over a thousand types in one workspace", () => {
    // Counting TOAST tightened this from 2,000 types to ~1,428. Pinned so that
    // a change to either constant has to be a decision rather than a surprise.
    expect(Math.floor(MAX_RELATIONS_PER_WORKSPACE_SCHEMA / RELATIONS_PER_TYPE)).toBe(1428);
  });
});
