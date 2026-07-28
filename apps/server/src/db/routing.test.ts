import { describe, expect, it } from "vitest";
import { schemaForWorkspace } from "./routing";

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
