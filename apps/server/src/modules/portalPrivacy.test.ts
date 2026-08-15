import { describe, expect, it } from "vitest";
import { erasureModeOf } from "./portalPrivacy";

describe("erasureModeOf (M48 self-service erasure)", () => {
  it("defaults to detach — the maker's records survive an end-user's erasure", () => {
    expect(erasureModeOf(null)).toBe("detach");
    expect(erasureModeOf({})).toBe("detach");
    expect(erasureModeOf(undefined)).toBe("detach");
  });

  it("honours an explicit opt-in to deletion", () => {
    expect(erasureModeOf({ portalErasure: "delete" })).toBe("delete");
  });

  it("treats anything unrecognised as the conservative mode", () => {
    // The value travels through exports, templates and backups; a config
    // that arrives holding nonsense must not delete a maker's records, and
    // must not throw on the way to answering either.
    for (const value of ["DELETE", "purge", true, 1, [], {}, "detach"]) {
      expect(erasureModeOf({ portalErasure: value })).toBe("detach");
    }
  });
});
