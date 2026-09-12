/**
 * Records captured with no network, and what happens to them afterwards.
 *
 * B77. B68 made a held write *say* it was held, which covered the tunnel case
 * and nothing more: the queue lived in memory, so closing the tab lost it. An
 * inspector underground, a stock count in a basement, a site visit with no
 * signal — those need the capture to survive being put in a pocket.
 *
 * ## The one decision the rest falls out of
 *
 * **The phone validates nothing and promises nothing.** It does not evaluate
 * cross-field constraints, aggregate invariants, period locks, quotas, unique
 * checks or sequences — it cannot, and a copy of that pipeline in the client
 * would be a second implementation to keep in step with the first. The server
 * stays the only authority on whether a record is acceptable.
 *
 * That is why the word on screen is **captured**, never *saved*. A capture is
 * a note the platform is holding on this device, not a row in a table. Three
 * of ROADMAP B67's four open questions answer themselves once that is settled:
 *
 * - **Sequences allocate on sync**, because the phone has no way to reserve a
 *   number without coordinating with every other phone. Reserving in advance
 *   would produce gaps in a sequence people read as complete; allocating late
 *   means the number is not known at capture time, which is honest and is why
 *   nothing offline displays one.
 * - **A period lock that closes between capture and sync refuses the replay**,
 *   and that is correct rather than unfortunate. The lock exists to say the
 *   month is settled. Special-casing a capture around it would make the lock a
 *   suggestion.
 * - **Aggregate rules cannot be evaluated for one queued line at all**, since
 *   they are checked over a whole group. They are checked on replay like
 *   everything else.
 *
 * The fourth question — what a refused replay does — is the one that needed a
 * real answer rather than a consequence: it is **held**, with the server's own
 * words attached, and the person can edit and retry it or throw it away.
 * Discarding silently would lose exactly the work this feature exists to keep.
 *
 * ## Refusal and failure are not the same thing
 *
 * The distinction this module turns on. A **refusal** is the server answering:
 * a 4xx, a validation error, a closed period. Retrying it unchanged will fail
 * again forever, so it holds and waits for a person. A **transport failure** is
 * no answer at all — still offline, or a 5xx — where the capture is untouched
 * and should simply be tried again later.
 *
 * Getting that backwards in either direction is bad in a different way: hold on
 * a transport failure and a lift journey turns every capture into homework;
 * retry a refusal and the queue never drains.
 */

export type CaptureState = "queued" | "held";

export interface Capture {
  /** Local, and never sent — the server allocates real ids. */
  id: string;
  workspaceId: string;
  appId: string;
  typeId: string;
  data: Record<string, unknown>;
  /** When the person recorded it, which is not when it is written. */
  capturedAt: string;
  state: CaptureState;
  /** The server's own words. Only ever set on a held capture. */
  refusedBecause?: string;
  /** How many times a replay has been attempted, for the operator's benefit. */
  attempts: number;
}

/** What the server said, once a replay has been attempted. */
export type ReplayOutcome =
  | { kind: "accepted" }
  /** The server answered and said no. A person has to change something. */
  | { kind: "refused"; because: string }
  /** No answer: still offline, or the server is having a bad day. */
  | { kind: "unreachable" };

/**
 * The capture to send next: the oldest one still queued.
 *
 * Oldest first, and one at a time. A stock count is a sequence of observations
 * and replaying it out of order would put them in the table in an order nobody
 * recorded them in — which matters for the created-at column people sort by,
 * and matters more for a sequence number allocated on arrival.
 */
export function nextToSend(captures: readonly Capture[]): Capture | null {
  const queued = captures.filter((capture) => capture.state === "queued");
  if (queued.length === 0) return null;
  return queued.reduce((oldest, candidate) =>
    candidate.capturedAt <= oldest.capturedAt ? candidate : oldest,
  );
}

/** The queue after the server answered about one capture. */
export function applyOutcome(
  captures: readonly Capture[],
  id: string,
  outcome: ReplayOutcome,
): Capture[] {
  return captures.flatMap((capture): Capture[] => {
    if (capture.id !== id) return [capture];
    // It is a real record now, and keeping a copy here would be a second truth
    // that nothing updates.
    if (outcome.kind === "accepted") return [];
    if (outcome.kind === "refused") {
      return [
        {
          ...capture,
          state: "held",
          refusedBecause: outcome.because,
          attempts: capture.attempts + 1,
        },
      ];
    }
    // Unreachable: untouched but counted, because a capture tried twenty times
    // is worth showing differently from one made a minute ago.
    return [{ ...capture, attempts: capture.attempts + 1 }];
  });
}

/**
 * Whether a drain should carry on after this outcome.
 *
 * A refusal is about one capture, so the next one may well be fine and the
 * drain continues. Unreachable is about the network, so it stops — trying
 * forty more in a row would just be forty more failures, and each one is a
 * request a metered connection pays for.
 */
export function shouldContinue(outcome: ReplayOutcome): boolean {
  return outcome.kind !== "unreachable";
}

/**
 * What a failed replay means, from the status the server gave it.
 *
 * Pure, and separate from the error classes, so the judgement is testable
 * without constructing a `Response`. The judgement is the whole feature: put a
 * capture in the wrong bucket and it is either lost to a retry loop or turned
 * into homework it did not need.
 *
 * - **No status at all** is no answer — still offline. Queued.
 * - **5xx** is the server having a bad day rather than an opinion about this
 *   record. Queued; the drain stops, so it is one attempt per reconnect.
 * - **401** is "you are not signed in", which is a state that changes without
 *   anybody editing the capture. Queued, so it goes through after the next
 *   sign-in rather than presenting as a refusal nobody can act on.
 * - **Everything else in 4xx** is the server's answer about this record: a
 *   validation error, a closed period, a quota, a permission. Held, because
 *   retrying it unchanged will fail the same way forever.
 */
export function outcomeForStatus(status: number | null, message: string): ReplayOutcome {
  if (status === null || status >= 500 || status === 401) return { kind: "unreachable" };
  return { kind: "refused", because: message };
}

/** A held capture, edited and sent back to the queue for another attempt. */
export function retryHeld(
  captures: readonly Capture[],
  id: string,
  data?: Record<string, unknown>,
): Capture[] {
  return captures.map((capture) =>
    capture.id === id
      ? {
          ...capture,
          state: "queued" as const,
          // The old reason is cleared rather than kept: showing yesterday's
          // refusal beside a capture that has since been changed is how
          // somebody concludes the edit did not take.
          refusedBecause: undefined,
          ...(data ? { data } : {}),
        }
      : capture,
  );
}

export function discard(captures: readonly Capture[], id: string): Capture[] {
  return captures.filter((capture) => capture.id !== id);
}

export function countsOf(captures: readonly Capture[]): { queued: number; held: number } {
  return {
    queued: captures.filter((capture) => capture.state === "queued").length,
    held: captures.filter((capture) => capture.state === "held").length,
  };
}

/**
 * A capture's identity on this device.
 *
 * Not a typed platform id: this never leaves the browser, and giving it one
 * would invite somebody to send it.
 *
 * The timestamp is padded because base 36 is only sortable at a fixed width —
 * `(2e6).toString(36)` is one character longer than `(1e6).toString(36)` and
 * therefore sorts *before* it. Today's millisecond values all happen to be the
 * same length, so this would have looked right for another thirty years and
 * then quietly stopped being. Nine characters covers past the year 5000.
 */
export function newCaptureId(now = Date.now(), random = Math.random): string {
  return `cap_${now.toString(36).padStart(9, "0")}_${random().toString(36).slice(2, 8)}`;
}
