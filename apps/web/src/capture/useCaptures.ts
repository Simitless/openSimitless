import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, api, OfflineError } from "../api";
import { useOnlineStatus } from "../useOnlineStatus";
import {
  applyOutcome,
  type Capture,
  countsOf,
  discard as discardFrom,
  newCaptureId,
  nextToSend,
  outcomeForStatus,
  type ReplayOutcome,
  retryHeld,
  shouldContinue,
} from "./queue";
import { canCapture, loadCaptures, putCapture, replaceCaptures } from "./store";

/**
 * The queue, in the application: loading it, adding to it, and draining it.
 *
 * `queue.ts` decides *what happens* and is pure; `store.ts` knows how to read
 * and write; this is the only part that talks to the network, and it is
 * deliberately the smallest of the three. Everything interesting was settled
 * before this file — which is why the drain below reads as a loop with no
 * opinions in it.
 *
 * ## One drain at a time, and why the guard is a ref
 *
 * `online` flipping while a drain is running would start a second one, and two
 * drains sharing a queue replay the same capture twice — which for a create is
 * a duplicate record, the one mistake this feature must not make. A `useRef`
 * rather than state because the guard has to be readable and settable
 * *synchronously*, and a state update is neither.
 */

export interface CaptureApi {
  captures: Capture[];
  queued: number;
  held: number;
  /** Whether this browser can hold a capture at all. */
  available: boolean;
  /** Put a record on the queue. Resolves once it is durably stored. */
  capture: (input: {
    workspaceId: string;
    appId: string;
    typeId: string;
    data: Record<string, unknown>;
  }) => Promise<void>;
  /** Send a held capture back to the queue, optionally with changed values. */
  retry: (id: string, data?: Record<string, unknown>) => Promise<void>;
  discard: (id: string) => Promise<void>;
  /** Try the queue now, whatever the browser thinks of the network. */
  drain: () => Promise<void>;
}

/** What the server said, from whatever the client layer threw. */
function outcomeOf(error: unknown): ReplayOutcome {
  // A transport failure has no status at all — the request never got an
  // answer, so there is nothing to read an opinion out of.
  if (error instanceof OfflineError) return outcomeForStatus(null, "");
  if (error instanceof ApiError) return outcomeForStatus(error.status, error.message);
  // Anything else is a bug in this client rather than an answer from the
  // server. Queued, because the one thing worse than an unexplained retry is
  // throwing away somebody's work on the strength of an error we do not
  // recognise.
  return outcomeForStatus(null, "");
}

export function useCaptures(userId: string | null): CaptureApi {
  const [captures, setCaptures] = useState<Capture[]>([]);
  const online = useOnlineStatus();
  const draining = useRef(false);
  // The drain reads the queue it was started with rather than a render's
  // snapshot, so a capture made mid-drain is not missed or replayed twice.
  const current = useRef<Capture[]>([]);

  const write = useCallback(
    async (next: Capture[]) => {
      current.current = next;
      setCaptures(next);
      if (userId) await replaceCaptures(userId, next);
    },
    [userId],
  );

  useEffect(() => {
    if (!userId) {
      current.current = [];
      setCaptures([]);
      return;
    }
    let cancelled = false;
    void loadCaptures(userId).then((rows) => {
      if (cancelled) return;
      current.current = rows;
      setCaptures(rows);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const drain = useCallback(async () => {
    if (!userId || draining.current) return;
    draining.current = true;
    try {
      for (;;) {
        const next = nextToSend(current.current);
        if (!next) return;
        let outcome: ReplayOutcome;
        try {
          await api.createEntry(next.workspaceId, next.appId, {
            typeId: next.typeId,
            data: next.data,
          });
          outcome = { kind: "accepted" };
        } catch (error) {
          outcome = outcomeOf(error);
        }
        await write(applyOutcome(current.current, next.id, outcome));
        if (!shouldContinue(outcome)) return;
      }
    } finally {
      draining.current = false;
    }
  }, [userId, write]);

  // Drain when the connection comes back, and once on mount for the captures
  // that were still queued when the tab was closed — which is the whole point
  // of storing them somewhere that survives a close.
  useEffect(() => {
    if (online) void drain();
  }, [online, drain]);

  const capture = useCallback<CaptureApi["capture"]>(
    async (input) => {
      if (!userId) throw new Error("cannot capture without an account");
      const row: Capture = {
        id: newCaptureId(),
        ...input,
        capturedAt: new Date().toISOString(),
        state: "queued",
        attempts: 0,
      };
      // Stored before the list is updated, so a crash between the two loses
      // the badge rather than the record. The other order loses the record.
      await putCapture(userId, row);
      const next = [...current.current, row];
      current.current = next;
      setCaptures(next);
      if (online) void drain();
    },
    [userId, online, drain],
  );

  const retry = useCallback<CaptureApi["retry"]>(
    async (id, data) => {
      await write(retryHeld(current.current, id, data));
      void drain();
    },
    [write, drain],
  );

  const discard = useCallback<CaptureApi["discard"]>(
    async (id) => {
      await write(discardFrom(current.current, id));
    },
    [write],
  );

  return {
    captures,
    ...countsOf(captures),
    available: canCapture(),
    capture,
    retry,
    discard,
    drain,
  };
}
