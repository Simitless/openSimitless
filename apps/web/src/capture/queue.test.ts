import { describe, expect, it } from "vitest";
import {
  applyOutcome,
  type Capture,
  countsOf,
  discard,
  newCaptureId,
  nextToSend,
  outcomeForStatus,
  retryHeld,
  shouldContinue,
} from "./queue";

const capture = (id: string, capturedAt: string, over: Partial<Capture> = {}): Capture => ({
  id,
  workspaceId: "ws_1",
  appId: "app_1",
  typeId: "typ_1",
  data: { fld_1: "a value" },
  capturedAt,
  state: "queued",
  attempts: 0,
  ...over,
});

describe("captures made with no network (B77)", () => {
  it("sends the oldest first, because a count is a sequence of observations", () => {
    const queue = [
      capture("b", "2026-09-10T10:05:00Z"),
      capture("a", "2026-09-10T10:00:00Z"),
      capture("c", "2026-09-10T10:09:00Z"),
    ];
    expect(nextToSend(queue)?.id).toBe("a");
  });

  it("does not offer a held capture, which is waiting on a person", () => {
    const queue = [
      capture("held", "2026-09-10T09:00:00Z", {
        state: "held",
        refusedBecause: "Quantity is required",
      }),
      capture("fresh", "2026-09-10T10:00:00Z"),
    ];
    expect(nextToSend(queue)?.id).toBe("fresh");
    expect(nextToSend([queue[0]!])).toBeNull();
  });

  it("drops an accepted capture rather than keeping a second copy of a record", () => {
    const queue = [capture("a", "2026-09-10T10:00:00Z"), capture("b", "2026-09-10T10:01:00Z")];
    const after = applyOutcome(queue, "a", { kind: "accepted" });
    expect(after.map((c) => c.id)).toEqual(["b"]);
  });

  it("holds a refusal with the server's own words", () => {
    const queue = [capture("a", "2026-09-10T10:00:00Z")];
    const [held] = applyOutcome(queue, "a", {
      kind: "refused",
      because: "September is closed and cannot take new records",
    });
    expect(held?.state).toBe("held");
    expect(held?.refusedBecause).toBe("September is closed and cannot take new records");
    expect(held?.attempts).toBe(1);
  });

  it("leaves an unreachable capture queued, so a lift journey is not homework", () => {
    // The distinction this module turns on. Holding here would turn every
    // temporary outage into a list of things a person has to go and resolve.
    const queue = [capture("a", "2026-09-10T10:00:00Z")];
    const [still] = applyOutcome(queue, "a", { kind: "unreachable" });
    expect(still?.state).toBe("queued");
    expect(still?.refusedBecause).toBeUndefined();
    expect(still?.attempts).toBe(1);
  });

  it("carries on past a refusal and stops at an outage", () => {
    // A refusal is about one capture; the next may be perfectly fine. No
    // answer is about the network, and forty more attempts are forty more
    // failures somebody's metered connection pays for.
    expect(shouldContinue({ kind: "refused", because: "…" })).toBe(true);
    expect(shouldContinue({ kind: "accepted" })).toBe(true);
    expect(shouldContinue({ kind: "unreachable" })).toBe(false);
  });

  it("reads a status the way a person would have to act on it", () => {
    // The judgement the whole feature turns on.
    expect(outcomeForStatus(null, "")).toEqual({ kind: "unreachable" });
    expect(outcomeForStatus(503, "bad gateway")).toEqual({ kind: "unreachable" });
    // Not signed in is a state that changes without anybody editing the
    // capture, so it waits rather than becoming a refusal nobody can act on.
    expect(outcomeForStatus(401, "unauthorized")).toEqual({ kind: "unreachable" });
    // These are the server's answer about this record, and will not change.
    expect(outcomeForStatus(422, "Quantity is required")).toEqual({
      kind: "refused",
      because: "Quantity is required",
    });
    expect(outcomeForStatus(403, "you may not write here").kind).toBe("refused");
    expect(outcomeForStatus(409, "September is closed").kind).toBe("refused");
  });

  it("clears the old reason when a held capture is edited and retried", () => {
    const queue = [
      capture("a", "2026-09-10T10:00:00Z", {
        state: "held",
        refusedBecause: "Quantity is required",
        attempts: 1,
      }),
    ];
    const [again] = retryHeld(queue, "a", { fld_1: "a value", fld_2: 7 });
    expect(again?.state).toBe("queued");
    // Yesterday's refusal beside a capture that has since changed is how
    // somebody concludes their edit did not take.
    expect(again?.refusedBecause).toBeUndefined();
    expect(again?.data).toEqual({ fld_1: "a value", fld_2: 7 });
    // The attempt count survives: it is the history, not the state.
    expect(again?.attempts).toBe(1);
  });

  it("retries without an edit too, for a refusal somebody fixed elsewhere", () => {
    // A closed period reopened, a quota raised: the capture itself was fine.
    const queue = [capture("a", "2026-09-10T10:00:00Z", { state: "held", refusedBecause: "…" })];
    const [again] = retryHeld(queue, "a");
    expect(again?.state).toBe("queued");
    expect(again?.data).toEqual({ fld_1: "a value" });
  });

  it("counts the two states apart, which is what the badge shows", () => {
    const queue = [
      capture("a", "2026-09-10T10:00:00Z"),
      capture("b", "2026-09-10T10:01:00Z"),
      capture("c", "2026-09-10T10:02:00Z", { state: "held", refusedBecause: "…" }),
    ];
    expect(countsOf(queue)).toEqual({ queued: 2, held: 1 });
  });

  it("discards only what was asked for", () => {
    const queue = [capture("a", "2026-09-10T10:00:00Z"), capture("b", "2026-09-10T10:01:00Z")];
    expect(discard(queue, "a").map((c) => c.id)).toEqual(["b"]);
    expect(discard(queue, "nope")).toHaveLength(2);
  });

  it("leaves an untouched capture untouched, whatever the outcome", () => {
    const queue = [capture("a", "2026-09-10T10:00:00Z"), capture("b", "2026-09-10T10:01:00Z")];
    for (const outcome of [
      { kind: "accepted" } as const,
      { kind: "refused", because: "no" } as const,
      { kind: "unreachable" } as const,
    ]) {
      const other = applyOutcome(queue, "a", outcome).find((c) => c.id === "b");
      expect(other).toEqual(queue[1]);
    }
  });

  it("gives every capture a distinct, time-ordered id", () => {
    const early = newCaptureId(1_000_000, () => 0.5);
    const later = newCaptureId(2_000_000, () => 0.5);
    expect(early < later).toBe(true);
    // Two in the same millisecond still differ, which a plain timestamp
    // would not — a fast tap on a form is not a hypothetical.
    expect(newCaptureId(1_000_000, () => 0.1)).not.toBe(newCaptureId(1_000_000, () => 0.9));
  });
});
