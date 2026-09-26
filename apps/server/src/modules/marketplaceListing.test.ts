import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { listingOfAppWhere } from "./marketplaceListing";

describe("listingOfAppWhere", () => {
  it("matches on the workspace as well as the app", () => {
    // Rendered rather than trusted: the bug was a query that read correctly
    // and named one column. Both must be in the SQL, bound to the values
    // from the path.
    const query = new PgDialect().sqlToQuery(listingOfAppWhere("ws_a", "app_b"));
    expect(query.sql).toContain('"workspace_id"');
    expect(query.sql).toContain('"app_id"');
    expect(query.params).toEqual(["ws_a", "app_b"]);
  });
});
