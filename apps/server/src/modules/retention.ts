import { Cron } from "croner";
import { lt } from "drizzle-orm";
import { controlSchema, dataSchema } from "@simitless/core";
import { env } from "../config";
import { controlDb } from "../db/control";
import { sweepOrphans } from "./orphanObjects";
import { forEachWorkspace } from "../db/routing";

/**
 * B23 — scheduled retention (legacy History cleanup @07:10 / sessions purge
 * @04:22): self-host data hygiene, OFF by default and opt-in per store via
 * environment:
 *
 * - HISTORY_RETENTION_DAYS  — entry-history snapshots older than N days are
 *   deleted (legacy kept 6 months → 180).
 * - ACTIONS_RETENTION_DAYS  — control-plane activity-log rows older than N.
 * - TIMINGS_RETENTION_DAYS  — B32 page-timing rows older than N. Unlike the
 *   two above this defaults to ON (90 days), because the table grows with
 *   traffic rather than with the platform: it is the one store where "keep
 *   everything forever" is a decision nobody made and everybody regrets.
 *
 * Note for audited workspaces: entry history is hash-chained (M41). Pruning
 * removes the chain's oldest links — the remaining chain stays internally
 * consistent, but its first row no longer has a stored parent. Retention is
 * therefore a deliberate operator choice, never a default.
 */

export function retentionCutoff(now: Date, days: number): Date {
  return new Date(now.getTime() - days * 24 * 3600 * 1000);
}

export async function runRetentionSweep(now = new Date()): Promise<{
  historyDeleted: number;
  actionsDeleted: number;
  timingsDeleted: number;
}> {
  let historyDeleted = 0;
  let actionsDeleted = 0;
  let timingsDeleted = 0;

  if (env.HISTORY_RETENTION_DAYS > 0) {
    const cutoff = retentionCutoff(now, env.HISTORY_RETENTION_DAYS);
    await forEachWorkspace(async (_workspaceId, db) => {
      const gone = await db
        .delete(dataSchema.entriesHistory)
        .where(lt(dataSchema.entriesHistory.changedAt, cutoff))
        .returning({ id: dataSchema.entriesHistory.id });
      historyDeleted += gone.length;
    });
  }

  if (env.ACTIONS_RETENTION_DAYS > 0) {
    const cutoff = retentionCutoff(now, env.ACTIONS_RETENTION_DAYS);
    const gone = await controlDb
      .delete(controlSchema.userActions)
      .where(lt(controlSchema.userActions.at, cutoff))
      .returning({ id: controlSchema.userActions.id });
    actionsDeleted = gone.length;
  }

  if (env.TIMINGS_RETENTION_DAYS > 0) {
    const cutoff = retentionCutoff(now, env.TIMINGS_RETENTION_DAYS);
    const gone = await controlDb
      .delete(controlSchema.pageTimings)
      .where(lt(controlSchema.pageTimings.at, cutoff))
      .returning({ id: controlSchema.pageTimings.id });
    timingsDeleted = gone.length;
  }

  return { historyDeleted, actionsDeleted, timingsDeleted };
}

let job: Cron | null = null;

/**
 * Start the daily sweep (04:22, the legacy hour).
 *
 * Two jobs on one schedule: pruning history/actions/timings past their
 * retention windows, and deleting storage objects nothing points at any more.
 * The retention windows are each opt-in; the orphan sweep is not, because
 * leaving deleted files on disk forever was a bug rather than a policy.
 */
export function startRetention(): void {
  // Deliberately no early return when every retention window is off: the
  // orphan sweep below is not opt-in. Leaving deleted files on disk forever
  // is the bug this fixes, not a retention policy somebody chose.

  job = new Cron("22 4 * * *", async () => {
    try {
      const { historyDeleted, actionsDeleted, timingsDeleted } = await runRetentionSweep();
      if (historyDeleted > 0 || actionsDeleted > 0 || timingsDeleted > 0)
        console.log(
          `[retention] pruned ${historyDeleted} history snapshot(s), ${actionsDeleted} action log(s), ${timingsDeleted} page timing(s)`,
        );
    } catch (error) {
      console.error("[retention] sweep failed:", error);
    }
    // Orphaned storage objects ride the same nightly pass rather than a cron
    // of their own: it is the same kind of work (delete what nothing points
    // at any more), and a second scheduler would be a second thing to notice
    // has stopped running. Its own try/catch, so a failure here does not look
    // like a retention failure and vice versa.
    try {
      const { deleted, failed, spared } = await sweepOrphans();
      if (deleted > 0 || failed > 0 || spared > 0)
        console.log(
          `[orphans] deleted ${deleted} object(s), ${failed} failed, ${spared} still referenced`,
        );
    } catch (error) {
      console.error("[orphans] sweep failed:", error);
    }
  });
  console.log(
    `[retention] daily sweep armed (history: ${env.HISTORY_RETENTION_DAYS || "off"}d, actions: ${env.ACTIONS_RETENTION_DAYS || "off"}d, timings: ${env.TIMINGS_RETENTION_DAYS || "off"}d)`,
  );
}

export function stopRetention(): void {
  job?.stop();
  job = null;
}
