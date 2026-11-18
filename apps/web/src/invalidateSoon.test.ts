import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { coalesceKeys, invalidateSoon } from "./invalidateSoon";

describe("coalesceKeys", () => {
  it("drops repeats", () => {
    expect(coalesceKeys([["entries"], ["entries"], ["types"]])).toEqual([["entries"], ["types"]]);
  });

  it("drops a key that a shorter one already covers", () => {
    expect(coalesceKeys([["entries", "ws", "app"], ["entries"]])).toEqual([["entries"]]);
    expect(
      coalesceKeys([
        ["entries", "ws", "app", "detail", "rec"],
        ["entries", "ws", "app"],
      ]),
    ).toEqual([["entries", "ws", "app"]]);
  });

  it("keeps keys that only look alike", () => {
    expect(
      coalesceKeys([
        ["entries", "ws1"],
        ["entries", "ws2"],
      ]),
    ).toEqual([
      ["entries", "ws1"],
      ["entries", "ws2"],
    ]);
    expect(coalesceKeys([["entries"], ["entriesArchive"]])).toEqual([
      ["entries"],
      ["entriesArchive"],
    ]);
  });
});

describe("invalidateSoon", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("invalidates once for everything asked in the window", () => {
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries").mockResolvedValue();
    invalidateSoon(queryClient, ["entries", "ws", "app"]);
    invalidateSoon(queryClient, ["entries"]);
    invalidateSoon(queryClient, ["entries"]);
    expect(invalidate).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(invalidate).toHaveBeenCalledTimes(1);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["entries"] });
  });

  it("starts a new window afterwards", () => {
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, "invalidateQueries").mockResolvedValue();
    invalidateSoon(queryClient, ["entries"]);
    vi.advanceTimersByTime(100);
    invalidateSoon(queryClient, ["types"]);
    vi.advanceTimersByTime(100);
    expect(invalidate.mock.calls.map(([filters]) => filters)).toEqual([
      { queryKey: ["entries"] },
      { queryKey: ["types"] },
    ]);
  });
});
