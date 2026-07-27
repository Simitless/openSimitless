import { describe, expect, it } from "vitest";
import {
  acquireFieldLock,
  fieldLocksForEntry,
  releaseFieldLock,
} from "./fieldLocks";

describe("field locks", () => {
  it("grants a free field to the first user", async () => {
    const r = await acquireFieldLock("e1", "fA", "alice");
    expect(r).toEqual({ holderId: "alice", acquired: true });
  });

  it("denies a field held by someone else, keeps the holder", async () => {
    await acquireFieldLock("e2", "fA", "alice");
    const r = await acquireFieldLock("e2", "fA", "bob");
    expect(r).toEqual({ holderId: "alice", acquired: false });
  });

  it("lets the same user renew their own lock", async () => {
    await acquireFieldLock("e3", "fA", "alice");
    expect((await acquireFieldLock("e3", "fA", "alice")).acquired).toBe(true);
  });

  it("only the holder can release", async () => {
    await acquireFieldLock("e4", "fA", "alice");
    await releaseFieldLock("e4", "fA", "bob"); // no-op
    expect(await fieldLocksForEntry("e4")).toEqual({ fA: "alice" });
    await releaseFieldLock("e4", "fA", "alice");
    expect(await fieldLocksForEntry("e4")).toEqual({});
  });

  it("snapshots only the given entry's field locks", async () => {
    await acquireFieldLock("e5", "fA", "alice");
    await acquireFieldLock("e5", "fB", "bob");
    await acquireFieldLock("e6", "fA", "carol");
    expect(await fieldLocksForEntry("e5")).toEqual({ fA: "alice", fB: "bob" });
    expect(await fieldLocksForEntry("e6")).toEqual({ fA: "carol" });
  });
});
