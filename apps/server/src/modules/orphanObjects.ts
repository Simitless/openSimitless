import { controlSchema } from "@simitless/core";
import { and, asc, eq, isNull, lt, sql } from "drizzle-orm";
import { env } from "../config";
import { controlDb } from "../db/control";
import { liveFileKeys } from "./liveFileUrls";
import { storage } from "./storage";
import { storageKeyOf } from "./storageKeys";
import { clearUsage } from "./storageUsage";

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
 * Whether a key is one this workspace is entitled to have deleted.
 *
 * A mark pairs a workspace id the *caller* supplied with a key parsed out of a
 * url that came from a **record**, and nothing made the two agree. A url is
 * just text in a JSONB value: paste another workspace's file url into a field,
 * delete the record, and the sweep is handed that workspace's key filed under
 * yours. It then checks the key against *your* live set — which of course does
 * not contain it — and deletes a file belonging to somebody who never touched
 * this platform's UI that day.
 *
 * Every key we write begins with the workspace that owns it, so the check is
 * one comparison. Refusing here rather than at the sweep is deliberate: a row
 * that should never have existed is better not written than reasoned about
 * later by code that has forgotten where it came from.
 */
export function ownsKey(workspaceId: string, storageKey: string): boolean {
  return workspaceId !== "" && storageKey.startsWith(`${workspaceId}/`);
}

/**
 * Record objects for deletion. Never throws.
 *
 * Called from delete paths, where a failure to write the bookkeeping must not
 * fail the delete itself — the same rule `logAction` follows. The worst case
 * of a lost mark is an orphaned file, which is exactly the state everything
 * was in before this existed.
 */
export function markOrphans(workspaceId: string, urls: Iterable<string>): void {
  const keys = [...urls]
    .map((url) => storageKeyOf(url))
    .filter((key): key is string => key !== null);
  void markOrphanKeys(workspaceId, keys).catch((error) =>
    console.error("[orphans] marking failed:", error),
  );
}

/**
 * The same, by key rather than by url, awaited, and reporting how many rows
 * were new.
 *
 * The storage audit needs all three: it has keys from a bucket listing rather
 * than urls from a record, it runs in a sweep that reports what it did, and
 * "how many objects did this pass newly suspect" is the number an operator
 * reads to decide whether the audit is behaving.
 */
export async function markOrphanKeys(workspaceId: string, keys: Iterable<string>): Promise<number> {
  const rows = [...new Set(keys)]
    .filter((storageKey) => ownsKey(workspaceId, storageKey))
    .map((storageKey) => ({ workspaceId, storageKey }));
  if (rows.length === 0) return 0;
  const inserted = await controlDb
    .insert(orphanObjects)
    .values(rows)
    // The same object marked twice is one row: a record deleted, restored
    // from history and deleted again would otherwise queue it repeatedly.
    .onConflictDoNothing()
    .returning({ id: orphanObjects.id });
  return inserted.length;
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
 * What to do with one marked object, given what its workspace still points at.
 *
 * Separated from the sweep because this is the whole of the correctness
 * argument and it is four lines: a **prefix** goes unconditionally; otherwise
 * **delete** only what a *complete* live set says nothing references, **spare**
 * what it says something does, and **defer** whenever the live set is missing
 * or partial.
 *
 * The defer case is the one worth stating out loud. An incomplete answer looks
 * exactly like "unreferenced" if you squint — every url the scan did not reach
 * is absent from the set — so treating partial as authoritative would delete
 * objects out from under live records precisely on the largest workspaces.
 * Leaking is recoverable. Deleting is not.
 *
 * The prefix exemption is not a shortcut, it is the only thing that works. A
 * prefix is minted in exactly one situation — a workspace being destroyed
 * (`markOrphanPrefix`) — so by the time the grace period is up there is no
 * schema left to read and `liveFileKeys` answers `null` for it. Running the
 * check would defer those rows on every pass forever, which is to say a purged
 * workspace's files would never actually be deleted: the whole point of the
 * prefix. And there is nothing to protect, because everything that could have
 * referenced them went with the workspace.
 */
export function orphanVerdict(
  storageKey: string,
  live: { keys: Set<string>; complete: boolean } | null,
  isPrefix = false,
): "delete" | "spare" | "defer" {
  if (isPrefix) return "delete";
  if (!live || !live.complete) return "defer";
  return live.keys.has(storageKey) ? "spare" : "delete";
}

/**
 * Delete marked objects, oldest first — the ones nothing still points at.
 *
 * One object at a time rather than in parallel: this is a background sweep
 * with no deadline, and a burst of concurrent DELETEs against object storage
 * buys nothing while making rate-limit failures likelier. A failure is
 * recorded on its own row and the pass continues — one unreachable object
 * must not stop the rest.
 *
 * ## Why a mark is not enough on its own
 *
 * A mark says the thing that named an object went away. It does not say the
 * object is unreferenced, because one object can be named twice: duplicating a
 * record copies its file field verbatim, so deleting the original marked a
 * picture the copy was still displaying — and seven days later the copy lost
 * it. That is data loss produced by a cleanup, which is worse than the leak the
 * cleanup exists to fix.
 *
 * So the marks are candidates and `liveFileKeys` is the check, run once per
 * workspace per pass rather than once per object. Anything still referenced is
 * unmarked outright: it is not an orphan, and leaving the row would have it
 * re-examined on every future pass forever.
 *
 * A workspace whose live set cannot be established — unreachable, or capped
 * because it is very large — keeps its marks untouched for this pass. Not an
 * error and not an attempt: nothing was tried, so nothing is counted against
 * the object's retry budget.
 */
export async function sweepOrphans(): Promise<{
  deleted: number;
  failed: number;
  spared: number;
  deferred: number;
}> {
  // The grace period is a correctness rule, not a tuning knob: a deleted
  // record can be rolled back from `entries_history`, and a restored row
  // pointing at files deleted the same second would be worse than the leak
  // this exists to fix.
  const cutoff = new Date(Date.now() - env.ORPHAN_GRACE_DAYS * 24 * 60 * 60 * 1000);
  const pending = await controlDb
    .select({
      id: orphanObjects.id,
      workspaceId: orphanObjects.workspaceId,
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

  // One live-set scan per workspace, shared by every one of its marks — and
  // only for workspaces that have a key to check. A workspace with nothing but
  // a purge prefix has no schema left to scan, and asking would be one failing
  // round trip per pass to reach an answer that is not consulted.
  const live = new Map<string, Awaited<ReturnType<typeof liveFileKeys>>>();
  for (const workspaceId of new Set(
    pending.filter((row) => !row.isPrefix).map((row) => row.workspaceId),
  ))
    live.set(workspaceId, await liveFileKeys(workspaceId));

  let deleted = 0;
  let failed = 0;
  let spared = 0;
  let deferred = 0;
  for (const row of pending) {
    const verdict = orphanVerdict(row.storageKey, live.get(row.workspaceId) ?? null, row.isPrefix);
    if (verdict === "defer") {
      deferred += 1;
      continue;
    }
    if (verdict === "spare") {
      // Still in use — by a duplicate, an import that echoed the url, or prose
      // that embeds it. Not an orphan, so the row goes rather than lingering
      // to be re-examined on every future pass forever.
      spared += 1;
      await controlDb
        .delete(orphanObjects)
        .where(eq(orphanObjects.id, row.id))
        .catch(() => {});
      continue;
    }
    try {
      if (row.isPrefix) {
        await storage.removePrefix(row.storageKey);
        // The workspace's objects are now actually gone, which is the moment
        // its accounting stops describing anything. Not at purge time: the
        // files outlive the rows by the grace period, and until they are
        // deleted somebody is still paying for them.
        await clearUsage(row.workspaceId);
      } else await storage.remove(row.storageKey);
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
  if (deferred > 0)
    console.warn(
      `[orphans] ${deferred} object(s) left marked: their workspace's live set could not be established this pass`,
    );
  return { deleted, failed, spared, deferred };
}
