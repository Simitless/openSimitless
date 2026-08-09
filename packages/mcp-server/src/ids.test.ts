import { describe, expect, it } from "vitest";
import { ENTITY_ID_PATTERN, entityId } from "./ids";

/**
 * The MCP SDK validates a tool's arguments before the tool runs, so these
 * schemas decide what an agent is *allowed* to send. Every tool taking an id
 * used `z.string().uuid()` until 2026-08-09 — which refused every id this
 * server itself hands out, leaving an agent with a validation error about a
 * value it had just read from `list_workspaces`.
 *
 * So the interesting assertions are the ones that would have caught that: a
 * real id is accepted, and a UUID is not.
 */

const REAL = {
  workspace: "ws_01k2m9xqf7e8ab0cdefghjkmnp",
  application: "app_01k2m9xqf7e8ab0cdefghjkmnp",
  type: "typ_01k2m9xqf7e8ab0cdefghjkmnp",
  entry: "rec_01k2m9xqf7e8ab0cdefghjkmnp",
};

describe("entity ids", () => {
  it.each(Object.entries(REAL))("accepts a real %s id", (_entity, id) => {
    expect(entityId("thing").safeParse(id).success).toBe(true);
  });

  it("refuses a UUID, which is what the old schemas demanded", () => {
    expect(entityId("workspace").safeParse("3f2504e0-4f89-11d3-9a0c-0305e82c3301").success).toBe(
      false,
    );
  });

  it("refuses the shapes a model invents when it is guessing", () => {
    for (const guess of ["ws_123", "workspace_01k2m9xqf7e8ab0cdefghjkmnp", "01k2m9xqf7e8ab0", ""]) {
      expect(entityId("workspace").safeParse(guess).success, guess).toBe(false);
    }
  });

  it("says what it wanted, since the model has to fix it without seeing this file", () => {
    const result = entityId("application").safeParse("nope");
    expect(result.success).toBe(false);
    const message = result.success ? "" : (result.error.issues[0]?.message ?? "");
    expect(message).toContain("application");
    expect(message, "an example is worth more than a regex to whoever reads it").toContain("ws_");
  });

  it("matches the suffix alphabet the platform mints (Crockford base32, no i/l/o/u)", () => {
    // Guards the copy of the pattern this standalone package keeps: a suffix
    // containing one of the excluded letters is not an id the platform can
    // have produced.
    expect(ENTITY_ID_PATTERN.test("ws_01k2m9xqf7e8ab0cdefghjkmnp")).toBe(true);
    expect(ENTITY_ID_PATTERN.test("ws_01k2m9xqf7e8ab0cdefghijkmn")).toBe(false); // 'i'
    expect(ENTITY_ID_PATTERN.test("ws_81k2m9xqf7e8ab0cdefghjkmnp")).toBe(false); // first char > 7
  });
});
