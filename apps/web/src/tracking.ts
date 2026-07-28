import { useSyncExternalStore } from "react";
import { api } from "./api";

/**
 * B21 P2 — the background position "centrale" (legacy trackingCentrale):
 * keeps ONE record's geo field updated with the device position at an
 * interval, across SPA navigation, until stopped. A floating pill (in the
 * shell) shows what's being tracked with reopen/stop; a wake lock is
 * requested where supported so a pocketed phone keeps fixing.
 *
 * The store is a plain module singleton — React only *observes* it, so
 * navigating away from the record (or the app) never interrupts tracking.
 * Repeated update failures stop it (legacy processError behaviour): better
 * silent-off than a red pill nobody sees updating a record that's gone.
 */

export interface TrackingTarget {
  workspaceId: string;
  appId: string;
  /** The record's table — the update needs it to find the row (M61 step 5b). */
  typeId: string;
  entryId: string;
  fieldId: string;
  /** Human label for the pill ("Truck 12 · Position"). */
  label: string;
  /** SPA path of the record, for the pill's reopen link. */
  path: string;
  intervalSeconds: number;
}

export interface TrackingState extends TrackingTarget {
  points: number;
  lastAt: string | null;
  lastError: string | null;
}

interface Deps {
  getPosition: () => Promise<{ lat: number; lng: number }>;
  updateField: (target: TrackingTarget, position: { lat: number; lng: number }) => Promise<void>;
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null;
}

const STORAGE_KEY = "simitless.tracking";
const MAX_CONSECUTIVE_FAILURES = 3;

export function createTrackingCentrale(deps: Deps) {
  let state: TrackingState | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let failures = 0;
  let wakeLock: { release?: () => Promise<void> } | null = null;
  const listeners = new Set<() => void>();

  const notify = () => {
    for (const listener of listeners) listener();
  };
  const persist = () => {
    try {
      if (state) deps.storage?.setItem(STORAGE_KEY, JSON.stringify(state));
      else deps.storage?.removeItem(STORAGE_KEY);
    } catch {
      // Storage unavailable — tracking still works for this page's lifetime.
    }
  };

  async function capture(): Promise<void> {
    if (!state) return;
    try {
      const position = await deps.getPosition();
      if (!state) return; // stopped while waiting for the fix
      await deps.updateField(state, position);
      if (!state) return;
      failures = 0;
      state = {
        ...state,
        points: state.points + 1,
        lastAt: new Date().toISOString(),
        lastError: null,
      };
      persist();
      notify();
    } catch (error) {
      if (!state) return;
      failures += 1;
      state = { ...state, lastError: error instanceof Error ? error.message : String(error) };
      if (failures >= MAX_CONSECUTIVE_FAILURES) stop();
      else notify();
    }
  }

  function start(target: TrackingTarget): void {
    stop();
    state = { ...target, points: 0, lastAt: null, lastError: null };
    failures = 0;
    persist();
    notify();
    void capture(); // immediate first fix, before the interval
    timer = setInterval(() => void capture(), Math.max(5, target.intervalSeconds) * 1000);
    // Best-effort wake lock (legacy did the same) — unsupported is fine.
    try {
      (
        navigator as {
          wakeLock?: { request: (kind: string) => Promise<{ release?: () => Promise<void> }> };
        }
      ).wakeLock
        ?.request("screen")
        .then((lock) => {
          wakeLock = lock;
        })
        .catch(() => {});
    } catch {
      /* not in a browser */
    }
  }

  function stop(): void {
    if (timer) clearInterval(timer);
    timer = null;
    state = null;
    failures = 0;
    void wakeLock?.release?.().catch(() => {});
    wakeLock = null;
    persist();
    notify();
  }

  /** Resume a persisted session (page reload) — permission already granted. */
  function resume(): void {
    try {
      const raw = deps.storage?.getItem(STORAGE_KEY);
      if (!raw) return;
      const stored = JSON.parse(raw) as TrackingState;
      // A session stored before the type was part of the target cannot be
      // resumed — the update would have no table to write to.
      if (stored?.typeId && stored?.entryId && stored?.fieldId) start(stored);
    } catch {
      deps.storage?.removeItem(STORAGE_KEY);
    }
  }

  return {
    start,
    stop,
    resume,
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

function realGetPosition(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("geolocation unavailable"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({
          lat: Number(position.coords.latitude.toFixed(6)),
          lng: Number(position.coords.longitude.toFixed(6)),
        }),
      (failure) => reject(new Error(failure.message)),
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 30_000 },
    );
  });
}

export const trackingCentrale = createTrackingCentrale({
  getPosition: realGetPosition,
  updateField: (target, position) =>
    api.updateEntry(target.workspaceId, target.appId, target.typeId, target.entryId, {
      [target.fieldId]: position,
    }) as Promise<unknown> as Promise<void>,
  storage: typeof localStorage === "undefined" ? null : localStorage,
});

// Reload resume: geolocation permission persists, the session should too.
if (typeof window !== "undefined") trackingCentrale.resume();

export function useBackgroundTracking(): TrackingState | null {
  return useSyncExternalStore(trackingCentrale.subscribe, trackingCentrale.getState, () => null);
}
