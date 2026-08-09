import { describe, expect, it } from "vitest";
import { orphanVerdict, ownsKey } from "./orphanObjects";

/**
 * The rule that decides whether a marked object is actually deleted.
 *
 * A mark says the thing that named an object went away. It does not say the
 * object is unreferenced, and the difference is not academic: duplicating a
 * record copies its file field verbatim, so deleting the original marked a
 * picture the copy was still displaying. Before this check the sweep removed it
 * seven days later — a cleanup that caused data loss, which is worse than the
 * leak the cleanup exists to fix.
 */

const live = (keys: string[], complete = true) => ({ keys: new Set(keys), complete });

/**
 * A mark pairs a workspace id the caller supplied with a key parsed out of a
 * url that came from a record — and a url in a record is just text somebody
 * typed. Without this check, pasting another workspace's file url into a field
 * and deleting the record hands the sweep that workspace's key filed under
 * yours; the reference check then consults *your* live set, does not find it,
 * and deletes a stranger's file.
 */
describe("whose object a mark may name", () => {
  it("accepts a key under the marking workspace", () => {
    expect(ownsKey("ws_1", "ws_1/app_1/typ_1/photo-1a2b3c4d.png")).toBe(true);
    expect(ownsKey("ws_1", "ws_1/")).toBe(true);
  });

  it("refuses another workspace's key", () => {
    expect(ownsKey("ws_1", "ws_2/app_1/typ_1/photo-1a2b3c4d.png")).toBe(false);
    expect(ownsKey("ws_1", "ws_2/")).toBe(false);
  });

  it("refuses a key that merely starts with the same characters", () => {
    // `ws_1` is not a parent of `ws_10`; only the separator makes it one.
    expect(ownsKey("ws_1", "ws_10/photo-1a2b3c4d.png")).toBe(false);
  });

  it("refuses everything when the workspace id is empty", () => {
    // An empty prefix matches nothing rather than matching every key, which is
    // what a bare `startsWith("/")`-style check would have done.
    expect(ownsKey("", "ws_1/photo.png")).toBe(false);
  });
});

describe("what to do with a marked object", () => {
  it("deletes what a complete answer says nothing points at", () => {
    expect(orphanVerdict("ws_1/gone.png", live(["ws_1/kept.png"]))).toBe("delete");
    expect(orphanVerdict("ws_1/gone.png", live([]))).toBe("delete");
  });

  it("spares what something still points at", () => {
    // The duplicate case, and the pasted-into-prose case: same object, two
    // referents, one of them deleted.
    expect(orphanVerdict("ws_1/shared.png", live(["ws_1/shared.png"]))).toBe("spare");
  });

  it("defers when the answer is missing", () => {
    // The workspace's database could not be read. That is not evidence of
    // absence, and treating it as such deletes everything the workspace owns.
    expect(orphanVerdict("ws_1/a.png", null)).toBe("defer");
  });

  it("defers when the answer is only partial", () => {
    // The trap this exists for: an incomplete live set looks exactly like
    // "unreferenced" — every url the scan did not reach is absent from it — so
    // acting on one would delete live objects, and would do it worst on the
    // biggest workspaces.
    expect(orphanVerdict("ws_1/a.png", live([], false))).toBe("defer");
    expect(orphanVerdict("ws_1/a.png", live(["ws_1/a.png"], false))).toBe("defer");
  });

  /**
   * A prefix is minted in exactly one situation — a workspace being destroyed —
   * so by sweep time there is no schema left to read and the live set for it is
   * `null` forever. Running the check would defer those rows on every pass and
   * a purged workspace's files would never be deleted at all, which is the one
   * thing the prefix exists to do.
   */
  it("takes a purge prefix unconditionally, because nothing is left to ask", () => {
    expect(orphanVerdict("ws_1/", null, true)).toBe("delete");
    expect(orphanVerdict("ws_1/", live([], false), true)).toBe("delete");
    // Even were the workspace somehow still readable, a prefix is not a key
    // and would never match one.
    expect(orphanVerdict("ws_1/", live(["ws_1/a.png"]), true)).toBe("delete");
  });
});
