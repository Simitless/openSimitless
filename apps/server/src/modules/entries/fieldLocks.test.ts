import { describe, expect, it } from "vitest";
import {
  acquireFieldLock,
  fieldLocksForEntry,
  fieldLocksInWorkspace,
  forceReleaseFieldLock,
  type LockRef,
  releaseFieldLock,
} from "./fieldLocks";

const ref = (parts: Partial<LockRef> = {}): LockRef => ({
  workspaceId: "ws1",
  typeId: "t1",
  entryId: "e1",
  fieldId: "fA",
  ...parts,
});

describe("field locks", () => {
  it("grants a free field to the first user", async () => {
    const r = await acquireFieldLock(ref({ entryId: "e1" }), "alice");
    expect(r).toEqual({ holderId: "alice", acquired: true });
  });

  it("denies a field held by someone else, keeps the holder", async () => {
    await acquireFieldLock(ref({ entryId: "e2" }), "alice");
    const r = await acquireFieldLock(ref({ entryId: "e2" }), "bob");
    expect(r).toEqual({ holderId: "alice", acquired: false });
  });

  it("lets the same user renew their own lock", async () => {
    await acquireFieldLock(ref({ entryId: "e3" }), "alice");
    expect((await acquireFieldLock(ref({ entryId: "e3" }), "alice")).acquired).toBe(true);
  });

  it("only the holder can release", async () => {
    await acquireFieldLock(ref({ entryId: "e4" }), "alice");
    await releaseFieldLock(ref({ entryId: "e4" }), "bob"); // no-op
    expect(await fieldLocksForEntry({ workspaceId: "ws1", typeId: "t1", entryId: "e4" })).toEqual({
      fA: "alice",
    });
    await releaseFieldLock(ref({ entryId: "e4" }), "alice");
    expect(await fieldLocksForEntry({ workspaceId: "ws1", typeId: "t1", entryId: "e4" })).toEqual(
      {},
    );
  });

  it("snapshots only the given entry's field locks", async () => {
    await acquireFieldLock(ref({ entryId: "e5", fieldId: "fA" }), "alice");
    await acquireFieldLock(ref({ entryId: "e6", fieldId: "fB" }), "bob");
    expect(await fieldLocksForEntry({ workspaceId: "ws1", typeId: "t1", entryId: "e5" })).toEqual({
      fA: "alice",
    });
    await releaseFieldLock(ref({ entryId: "e5", fieldId: "fA" }), "alice");
    await releaseFieldLock(ref({ entryId: "e6", fieldId: "fB" }), "bob");
  });
});

/**
 * B47 — the admin listing, and the two scoping traps that would make it lie:
 * a lock from ANOTHER workspace appearing in this one's list, and an entry
 * whose id is a prefix of another's bleeding across.
 */
describe("workspace-wide listing", () => {
  it("lists what is held here, with the ids needed to link to it", async () => {
    await acquireFieldLock(ref({ entryId: "e10", fieldId: "fA" }), "alice");
    const held = await fieldLocksInWorkspace("ws1");
    const mine = held.find((lock) => lock.entryId === "e10");
    expect(mine).toMatchObject({
      typeId: "t1",
      entryId: "e10",
      fieldId: "fA",
      holderId: "alice",
    });
    expect(mine?.expiresInMs, "an age to show, not just a fact").toBeGreaterThan(0);
    await releaseFieldLock(ref({ entryId: "e10", fieldId: "fA" }), "alice");
  });

  it("never reports another workspace's locks", async () => {
    await acquireFieldLock(ref({ workspaceId: "ws2", entryId: "e11" }), "mallory");
    const held = await fieldLocksInWorkspace("ws1");
    expect(held.some((lock) => lock.holderId === "mallory")).toBe(false);
    await releaseFieldLock(ref({ workspaceId: "ws2", entryId: "e11" }), "mallory");
  });

  it("an entry id that prefixes another does not bleed into its snapshot", async () => {
    await acquireFieldLock(ref({ entryId: "rec_1", fieldId: "fA" }), "alice");
    await acquireFieldLock(ref({ entryId: "rec_12", fieldId: "fB" }), "bob");
    expect(
      await fieldLocksForEntry({ workspaceId: "ws1", typeId: "t1", entryId: "rec_1" }),
    ).toEqual({ fA: "alice" });
    await releaseFieldLock(ref({ entryId: "rec_1", fieldId: "fA" }), "alice");
    await releaseFieldLock(ref({ entryId: "rec_12", fieldId: "fB" }), "bob");
  });

  it("a forced release takes the field from its holder and says whose it was", async () => {
    await acquireFieldLock(ref({ entryId: "e12" }), "alice");
    expect(await forceReleaseFieldLock(ref({ entryId: "e12" }))).toBe("alice");
    expect(await fieldLocksForEntry({ workspaceId: "ws1", typeId: "t1", entryId: "e12" })).toEqual(
      {},
    );
    // Forcing a free field is a no-op that says so, not an error.
    expect(await forceReleaseFieldLock(ref({ entryId: "e12" }))).toBeNull();
  });
});
