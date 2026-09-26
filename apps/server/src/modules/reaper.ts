import { Cron } from "croner";
import { and, eq, inArray, isNotNull, max, sql } from "drizzle-orm";
import { controlSchema } from "@simitless/core";
import { env } from "../config";
import { controlDb } from "../db/control";
import { runExclusive } from "./jobLock";
import { purgeWorkspace } from "./purge";

const { users, sessions, workspaces, workspaceMembers } = controlSchema;

/**
 * M61 — reclaim abandoned demo workspaces.
 *
 * The landing page mints a real workspace and a real app for every one-click
 * template demo, from an anonymous guest session. That is deliberate: the
 * demo has to be the actual product, not a mock. But once record storage moves
 * to a table per type (DESIGN-STORAGE.md), each of those demos becomes real
 * DDL and permanent catalog growth — a database that only ever gets bigger,
 * driven by traffic from people who never signed up.
 *
 * So this is a prerequisite for that change rather than a follow-up: without
 * it there is no way back from demo traffic.
 *
 * What it will not touch, deliberately:
 * - a workspace with **any non-anonymous member** — someone signed up, so it
 *   is theirs, however quiet it has been
 * - a workspace with more than one member — a shared space, even among guests
 * - anything inside the idle window, measured from the newest signal we have
 *   (workspace creation or the owner's last session)
 */

/** Should this workspace be reclaimed? Split out so the policy is testable. */
export function reapable(
  input: {
    /** True when every member is an anonymous/guest account. */
    guestOnly: boolean;
    memberCount: number;
    lastActiveAt: Date;
  },
  now: Date,
  idleDays: number,
): boolean {
  if (idleDays <= 0) return false; // sweep disabled
  if (!input.guestOnly) return false; // a real account owns this
  if (input.memberCount !== 1) return false; // shared, even if only among guests
  const idleMs = now.getTime() - input.lastActiveAt.getTime();
  return idleMs >= idleDays * 86_400_000;
}

export interface ReapSummary {
  considered: number;
  reaped: number;
  failed: number;
}

/**
 * One pass. Workspaces are purged **one at a time**, not in a single
 * transaction: dropping thousands of relations at once exceeds
 * `max_locks_per_transaction` (measured — see DESIGN-STORAGE.md §3B), and a
 * failure on one abandoned demo must not roll back the rest of the sweep.
 */
export async function runReaperSweep(now = new Date()): Promise<ReapSummary> {
  const summary: ReapSummary = { considered: 0, reaped: 0, failed: 0 };
  if (env.DEMO_REAP_IDLE_DAYS <= 0) return summary;

  const rows = await controlDb
    .select({
      id: workspaces.id,
      createdAt: workspaces.createdAt,
      memberCount: sql<number>`count(${workspaceMembers.userId})::int`,
      // A workspace is guest-only when no member is a signed-up account.
      realMembers: sql<number>`count(*) filter (where ${users.isAnonymous} is not true)::int`,
      lastSessionAt: max(sessions.updatedAt),
    })
    .from(workspaces)
    .innerJoin(workspaceMembers, eq(workspaceMembers.workspaceId, workspaces.id))
    .innerJoin(users, eq(users.id, workspaceMembers.userId))
    .leftJoin(sessions, eq(sessions.userId, users.id))
    .groupBy(workspaces.id);

  for (const row of rows) {
    summary.considered++;
    const lastActiveAt =
      row.lastSessionAt && row.lastSessionAt > row.createdAt ? row.lastSessionAt : row.createdAt;
    const shouldReap = reapable(
      { guestOnly: row.realMembers === 0, memberCount: row.memberCount, lastActiveAt },
      now,
      env.DEMO_REAP_IDLE_DAYS,
    );
    if (!shouldReap) continue;
    try {
      await purgeWorkspace(row.id);
      await controlDb.delete(workspaces).where(eq(workspaces.id, row.id));
      summary.reaped++;
    } catch (error) {
      summary.failed++;
      console.error(`[reaper] could not reclaim workspace ${row.id}:`, error);
    }
  }
  return summary;
}

/**
 * Guest accounts left with no workspace at all — the other half of the same
 * litter. Removed only once they own nothing, so this can never take an
 * account that still has data.
 */
export async function reapOrphanGuests(): Promise<number> {
  if (env.DEMO_REAP_IDLE_DAYS <= 0) return 0;
  const orphans = await controlDb
    .select({ id: users.id })
    .from(users)
    .leftJoin(workspaceMembers, eq(workspaceMembers.userId, users.id))
    .where(and(eq(users.isAnonymous, true), isNotNull(users.id)))
    .groupBy(users.id)
    .having(sql`count(${workspaceMembers.workspaceId}) = 0`);
  if (orphans.length === 0) return 0;
  await controlDb.delete(users).where(
    inArray(
      users.id,
      orphans.map((row) => row.id),
    ),
  );
  return orphans.length;
}

let job: Cron | null = null;

/** Arm the nightly sweep (01:35, clear of the backup and domain windows). */
export function startReaper(): void {
  if (job || env.DEMO_REAP_IDLE_DAYS <= 0) return;
  job = new Cron("35 1 * * *", async () => {
    try {
      const run = await runExclusive("reaper", async () => ({
        ...(await runReaperSweep()),
        guests: await reapOrphanGuests(),
      }));
      if (!run.ran) return;
      const { considered, reaped, failed, guests } = run.value;
      console.log(
        `[reaper] considered ${considered}: ${reaped} reclaimed, ${failed} failed, ${guests} orphan guests removed`,
      );
    } catch (error) {
      console.error("[reaper] sweep failed:", error);
    }
  });
  console.log(`[reaper] armed (guest workspaces idle ${env.DEMO_REAP_IDLE_DAYS}d are reclaimed)`);
}

export function stopReaper(): void {
  job?.stop();
  job = null;
}
