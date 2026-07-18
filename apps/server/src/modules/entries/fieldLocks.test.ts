import { describe, expect, it } from "vitest";
import {
  acquireFieldLock,
  fieldLocksForEntry,
  releaseFieldLock,
} from "./fieldLocks";

describe("field locks", () => {
  it("grants a free field to the first user", () => {
    const r = acquireFieldLock("e1", "fA", "alice");
    expect(r).toEqual({ holderId: "alice", acquired: true });
  });

  it("denies a field held by someone else, keeps the holder", () => {
    acquireFieldLock("e2", "fA", "alice");
    const r = acquireFieldLock("e2", "fA", "bob");
    expect(r).toEqual({ holderId: "alice", acquired: false });
  });

  it("lets the same user renew their own lock", () => {
    acquireFieldLock("e3", "fA", "alice");
    expect(acquireFieldLock("e3", "fA", "alice").acquired).toBe(true);
  });

  it("only the holder can release", () => {
    acquireFieldLock("e4", "fA", "alice");
    releaseFieldLock("e4", "fA", "bob"); // no-op
    expect(fieldLocksForEntry("e4")).toEqual({ fA: "alice" });
    releaseFieldLock("e4", "fA", "alice");
    expect(fieldLocksForEntry("e4")).toEqual({});
  });

  it("snapshots only the given entry's field locks", () => {
    acquireFieldLock("e5", "fA", "alice");
    acquireFieldLock("e5", "fB", "bob");
    acquireFieldLock("e6", "fA", "carol");
    expect(fieldLocksForEntry("e5")).toEqual({ fA: "alice", fB: "bob" });
    expect(fieldLocksForEntry("e6")).toEqual({ fA: "carol" });
  });
});
