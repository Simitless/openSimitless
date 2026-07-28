import { describe, expect, it } from "vitest";
import {
  historyTableNameForType,
  MAX_TYPE_TABLES_PER_DATABASE,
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
    expect(MAX_TYPE_TABLES_PER_DATABASE).toBe(10_000);
  });
});
