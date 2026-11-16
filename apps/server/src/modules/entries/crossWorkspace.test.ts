import { describe, expect, it } from "vitest";
import { entryCountSelect } from "./crossWorkspace";

const WS = "ws_01m7bhnnnmer79r6m8pt8crgv7";
const ORDERS = "typ_01m7bhpg2sfez9nm41j9ckysv8";
const LINES = "typ_01m7bhpg2sfez9nm41j9ckysv9";

describe("entryCountSelect", () => {
  it("sums a count per table, and says whose it is", () => {
    expect(entryCountSelect(WS, [ORDERS, LINES])).toBe(
      `SELECT '${WS}'::text AS workspace_id, ` +
        `((SELECT count(*) FROM "${WS}"."ent_${ORDERS}") + ` +
        `(SELECT count(*) FROM "${WS}"."ent_${LINES}"))::bigint AS total`,
    );
  });

  it("is zero for a workspace with no tables, rather than an empty sum", () => {
    expect(entryCountSelect(WS, [])).toBe(
      `SELECT '${WS}'::text AS workspace_id, (0)::bigint AS total`,
    );
  });

  it("refuses a workspace or a type that is not an id — both are interpolated", () => {
    expect(() => entryCountSelect(`${WS}'; DROP SCHEMA x; --`, [ORDERS])).toThrow();
    expect(() => entryCountSelect(WS, ['typ_x"; DROP TABLE y; --'])).toThrow();
  });
});
