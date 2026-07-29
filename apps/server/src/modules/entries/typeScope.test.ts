import { describe, expect, it } from "vitest";
import type { DataDb } from "../../db/routing";
import { countEntriesOfTypes } from "./typeScope";

/**
 * The cross-type sweeps need a database, so their answers are checked against
 * real data. What is worth pinning without one is the part that cannot be
 * checked by looking at a total: `countEntriesOfTypes` builds its statement by
 * **interpolating table names**, because an identifier cannot be a bound
 * parameter.
 *
 * That is safe only because every name goes through `tableNameForType`, which
 * refuses anything that is not a TypeID. This asserts the refusal reaches the
 * caller rather than being swallowed — and that the empty case answers without
 * a query at all, since the quota check runs before every record create.
 */
const noDatabase = new Proxy({} as DataDb, {
  get() {
    throw new Error("the database must not be touched");
  },
});

describe("countEntriesOfTypes", () => {
  it("answers zero without querying when there are no tables", async () => {
    await expect(countEntriesOfTypes(noDatabase, "ws_1", [])).resolves.toBe(0);
  });

  it("refuses a type id it cannot safely name, before reaching the database", async () => {
    await expect(
      countEntriesOfTypes(noDatabase, "ws_1", ['typ_x"; DROP TABLE types; --']),
    ).rejects.toThrow(/refusing to build a table name/);
  });
});
