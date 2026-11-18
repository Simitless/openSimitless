import type { QueryClient, QueryKey } from "@tanstack/react-query";

/**
 * Invalidate, once, what several things asked to have invalidated at about
 * the same moment.
 *
 * One save of a record reaches a browser as several reasons to read it back:
 * the save's own "that worked, refresh", the server's announcement of the
 * change over the socket, and another announcement for each record the
 * change made the server recalculate. Each was an `invalidateQueries`, and an
 * invalidation that arrives while a read is in flight cancels it and starts
 * another — so one sentence typed by one of two people in a record was about
 * fourteen requests (B98).
 *
 * Here they collect for a moment and go out together: every key asked for in
 * the window, less the ones a shorter key in the same window already covers
 * (`["entries"]` covers `["entries", workspace, app]`).
 *
 * A tenth of a second: long enough to gather a save's echo, which arrives
 * within a few milliseconds of its response, and short enough that nobody
 * watching a colleague's edit appear can tell.
 */
const WINDOW_MS = 100;

/** `keys` without duplicates and without any key that a shorter one covers. */
export function coalesceKeys(keys: readonly QueryKey[]): QueryKey[] {
  const spelled = [...new Set(keys.map((key) => JSON.stringify(key)))];
  const kept = spelled.filter(
    (candidate) =>
      !spelled.some((other) => {
        if (other === candidate) return false;
        const prefix = JSON.parse(other) as unknown[];
        const full = JSON.parse(candidate) as unknown[];
        return (
          prefix.length < full.length &&
          prefix.every((part, index) => JSON.stringify(part) === JSON.stringify(full[index]))
        );
      }),
  );
  return kept.map((key) => JSON.parse(key) as QueryKey);
}

const waiting = new WeakMap<
  QueryClient,
  { keys: QueryKey[]; timer: ReturnType<typeof setTimeout> }
>();

export function invalidateSoon(queryClient: QueryClient, queryKey: QueryKey): void {
  const batch = waiting.get(queryClient);
  if (batch) {
    batch.keys.push(queryKey);
    return;
  }
  const keys: QueryKey[] = [queryKey];
  const timer = setTimeout(() => {
    waiting.delete(queryClient);
    for (const key of coalesceKeys(keys)) void queryClient.invalidateQueries({ queryKey: key });
  }, WINDOW_MS);
  waiting.set(queryClient, { keys, timer });
}
