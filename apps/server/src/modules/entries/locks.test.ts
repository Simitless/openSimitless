import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { acquireLock, lockHolder, releaseLock } from "./locks";

// REDIS_URL is unset in tests, so this exercises the in-memory store.
describe("edit locks (M16/M20)", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("grants a free lock and reports the holder", async () => {
    await expect(acquireLock("e-1", "alice")).resolves.toEqual({
      holderId: "alice",
      acquired: true,
    });
    await expect(lockHolder("e-1")).resolves.toBe("alice");
  });

  it("refuses a held lock but lets the holder renew", async () => {
    await acquireLock("e-2", "alice");
    await expect(acquireLock("e-2", "bob")).resolves.toEqual({
      holderId: "alice",
      acquired: false,
    });
    await expect(acquireLock("e-2", "alice")).resolves.toEqual({
      holderId: "alice",
      acquired: true,
    });
  });

  it("expires after the 30s TTL", async () => {
    await acquireLock("e-3", "alice");
    vi.advanceTimersByTime(31_000);
    await expect(lockHolder("e-3")).resolves.toBeNull();
    await expect(acquireLock("e-3", "bob")).resolves.toEqual({
      holderId: "bob",
      acquired: true,
    });
  });

  it("release is holder-only", async () => {
    await acquireLock("e-4", "alice");
    await releaseLock("e-4", "bob"); // not the holder — no-op
    await expect(lockHolder("e-4")).resolves.toBe("alice");
    await releaseLock("e-4", "alice");
    await expect(lockHolder("e-4")).resolves.toBeNull();
  });
});
