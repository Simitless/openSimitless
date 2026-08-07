import { controlSchema } from "@simitless/core";
import { and, asc, eq, isNull, lt, sql } from "drizzle-orm";
import { env } from "../config";
import { controlDb } from "../db/control";
import { storage } from "./storage";
import { storageKeyOf } from "./storageKeys";

const { orphanObjects } = controlSchema;

/**
 * Mark-and-sweep deletion of uploaded files.
 *
 * Until this, nothing ever deleted a stored object: purging a workspace
 * removed its rows and left every file behind. Marking rather than deleting
 * inline is deliberate on two counts. A delete somebody asked for must not
 * fail because object storage is briefly unreachable — the row is theirs to
 * lose, the cleanup is ours to retry. And a mistake in the *marking* is
 * recoverable while the rows are still here; an inline delete would already
 * have happened.
 */

/** How many objects one sweep pass will try. Bounded so a huge purge does not
 * turn into an hours-long single run holding a connection. */
export const SWEEP_BATCH = 500;

/** Give up retrying an object after this many failed passes, but keep the row. */
export const MAX_ATTEMPTS = 10;

/**
 * Record objects for deletion. Never throws.
 *
 * Called from delete paths, where a failure to write the bookkeeping must not
 * fail the delete itself — the same rule `logAction` follows. The worst case
 * of a lost mark is an orphaned file, which is exactly the state everything
 * was in before this existed.
 */
export function markOrphans(workspaceId: string, urls: Iterable<string>): void {
  const rows = [...urls]
    .map((url) => storageKeyOf(url))
    .filter((key): key is string => key !== null)
    .map((storageKey) => ({ workspaceId, storageKey }));
  if (rows.length === 0) return;
  void controlDb
    .insert(orphanObjects)
    .values(rows)
    // The same object marked twice is one row: a record deleted, restored
    // from history and deleted again would otherwise queue it repeatedly.
    .onConflictDoNothing()
    .catch((error) => console.error("[orphans] marking failed:", error));
}

/**
 * Mark a whole workspace's files. Never throws, like `markOrphans`.
 *
 * One row, not one per file: purging a workspace happens *while* the rows
 * naming those files are being dropped, so enumerating them would mean
 * reading what is about to cease to exist. Both drivers store a workspace's
 * objects under one `<workspaceId>/` prefix, which is exactly the handle this
 * needs.
 */
export function markOrphanPrefix(workspaceId: string): void {
  void controlDb
    .insert(orphanObjects)
    .values({ workspaceId, storageKey: `${workspaceId}/`, isPrefix: true })
    .onConflictDoNothing()
    .catch((error) => console.error("[orphans] marking the prefix failed:", error));
}

/**
 * Delete marked objects, oldest first.
 *
 * One object at a time rather than in parallel: this is a background sweep
 * with no deadline, and a burst of concurrent DELETEs against object storage
 * buys nothing while making rate-limit failures likelier. A failure is
 * recorded on its own row and the pass continues — one unreachable object
 * must not stop the rest.
 */
export async function sweepOrphans(): Promise<{ deleted: number; failed: number }> {
  // The grace period is a correctness rule, not a tuning knob: a deleted
  // record can be rolled back from `entries_history`, and a restored row
  // pointing at files deleted the same second would be worse than the leak
  // this exists to fix.
  const cutoff = new Date(Date.now() - env.ORPHAN_GRACE_DAYS * 24 * 60 * 60 * 1000);
  const pending = await controlDb
    .select({
      id: orphanObjects.id,
      storageKey: orphanObjects.storageKey,
      isPrefix: orphanObjects.isPrefix,
      attempts: orphanObjects.attempts,
    })
    .from(orphanObjects)
    .where(
      and(
        isNull(orphanObjects.deletedAt),
        lt(orphanObjects.attempts, MAX_ATTEMPTS),
        lt(orphanObjects.markedAt, cutoff),
      ),
    )
    .orderBy(asc(orphanObjects.markedAt))
    .limit(SWEEP_BATCH);

  let deleted = 0;
  let failed = 0;
  for (const row of pending) {
    try {
      if (row.isPrefix) await storage.removePrefix(row.storageKey);
      else await storage.remove(row.storageKey);
      await controlDb
        .update(orphanObjects)
        .set({ deletedAt: new Date(), error: null })
        .where(eq(orphanObjects.id, row.id));
      deleted += 1;
    } catch (error) {
      failed += 1;
      // The attempt count is what eventually stops a permanently-failing
      // object from being retried forever; the row stays so an operator can
      // still see it, and the message says why.
      await controlDb
        .update(orphanObjects)
        .set({
          error: error instanceof Error ? error.message : String(error),
          attempts: sql`${orphanObjects.attempts} + 1`,
        })
        .where(eq(orphanObjects.id, row.id))
        .catch(() => {});
    }
  }
  return { deleted, failed };
}
