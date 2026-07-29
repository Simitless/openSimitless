import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTrackingCentrale, type TrackingTarget } from "./tracking";

const TARGET: TrackingTarget = {
  workspaceId: "ws",
  appId: "app",
  typeId: "typ-1",
  entryId: "rec-1",
  fieldId: "f-pos",
  label: "Truck 12 · Position",
  path: "/w/ws/a/app/e/rec-1",
  intervalSeconds: 30,
};

function fakeStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  };
}

describe("trackingCentrale (B21 P2)", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("captures immediately, then on the interval, updating the record field", async () => {
    const updates: unknown[] = [];
    const centrale = createTrackingCentrale({
      getPosition: async () => ({ lat: 48.85, lng: 2.35 }),
      updateField: async (target, position) => void updates.push([target.entryId, position]),
      storage: fakeStorage(),
    });
    centrale.start(TARGET);
    await vi.advanceTimersByTimeAsync(0);
    expect(updates.length).toBe(1);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(updates.length).toBe(2);
    expect(centrale.getState()?.points).toBe(2);
    expect(centrale.getState()?.lastAt).toBeTruthy();
    centrale.stop();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(updates.length).toBe(2);
    expect(centrale.getState()).toBeNull();
  });

  it("stops itself after repeated consecutive failures", async () => {
    let calls = 0;
    const centrale = createTrackingCentrale({
      getPosition: async () => ({ lat: 0, lng: 0 }),
      updateField: async () => {
        calls++;
        throw new Error("record was deleted");
      },
      storage: fakeStorage(),
    });
    centrale.start(TARGET);
    await vi.advanceTimersByTimeAsync(0);
    expect(centrale.getState()?.lastError).toContain("deleted");
    await vi.advanceTimersByTimeAsync(30_000);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(calls).toBe(3);
    expect(centrale.getState()).toBeNull(); // gave up
    await vi.advanceTimersByTimeAsync(120_000);
    expect(calls).toBe(3);
  });

  it("a success in between resets the failure count", async () => {
    let fail = true;
    const centrale = createTrackingCentrale({
      getPosition: async () => ({ lat: 0, lng: 0 }),
      updateField: async () => {
        if (fail) throw new Error("flaky");
      },
      storage: fakeStorage(),
    });
    centrale.start(TARGET);
    await vi.advanceTimersByTimeAsync(0); // fail 1
    await vi.advanceTimersByTimeAsync(30_000); // fail 2
    fail = false;
    await vi.advanceTimersByTimeAsync(30_000); // success resets
    fail = true;
    await vi.advanceTimersByTimeAsync(30_000); // fail 1 again
    await vi.advanceTimersByTimeAsync(30_000); // fail 2 again — still alive
    expect(centrale.getState()).not.toBeNull();
  });

  it("persists the session and resumes it", async () => {
    const storage = fakeStorage();
    const first = createTrackingCentrale({
      getPosition: async () => ({ lat: 1, lng: 2 }),
      updateField: async () => {},
      storage,
    });
    first.start(TARGET);
    await vi.advanceTimersByTimeAsync(0);
    // "Reload": a fresh centrale over the same storage picks the session up.
    const second = createTrackingCentrale({
      getPosition: async () => ({ lat: 1, lng: 2 }),
      updateField: async () => {},
      storage,
    });
    expect(second.getState()).toBeNull();
    second.resume();
    expect(second.getState()?.entryId).toBe("rec-1");
    second.stop();
    expect(storage.getItem("simitless.tracking")).toBeNull();
  });
});
