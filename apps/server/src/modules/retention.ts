import { Cron } from "croner";
import { lt } from "drizzle-orm";
import { controlSchema, dataSchema } from "@simitless/core";
import { env } from "../config";
import { controlDb } from "../db/control";
import { sweepOrphans } from "./orphanObjects";
import { runExclusive } from "./jobLock";
import { runStorageAudit } from "./storageAudit";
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
  bandwidthDeleted: number;
}> {
  let historyDeleted = 0;
  let actionsDeleted = 0;
  let timingsDeleted = 0;
  let bandwidthDeleted = 0;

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

  if (env.BANDWIDTH_RETENTION_DAYS > 0) {
    // Compared as text, because the column is a `YYYY-MM-DD` day rather than an
    // instant — and that ordering is exactly why the format was chosen.
    const cutoff = retentionCutoff(now, env.BANDWIDTH_RETENTION_DAYS).toISOString().slice(0, 10);
    const gone = await controlDb
      .delete(controlSchema.workspaceBandwidth)
      .where(lt(controlSchema.workspaceBandwidth.day, cutoff))
      .returning({ day: controlSchema.workspaceBandwidth.day });
    bandwidthDeleted = gone.length;
  }

  return { historyDeleted, actionsDeleted, timingsDeleted, bandwidthDeleted };
}

let job: Cron | null = null;

/**
 * Start the daily sweep (04:22, the legacy hour).
 *
 * Three jobs on one schedule, in order: pruning history/actions/timings past
 * their retention windows, deleting storage objects nothing points at any
 * more, and reconciling the object store against what the platform believes it
 * holds. The retention windows are each opt-in; the other two are not, because
 * leaving deleted files on disk forever was a bug rather than a policy, and
 * not knowing how much a workspace stores is not a policy either.
 */
export function startRetention(): void {
  // Deliberately no early return when every retention window is off: the
  // orphan sweep below is not opt-in. Leaving deleted files on disk forever
  // is the bug this fixes, not a retention policy somebody chose.

  // All three stages under one lock: they are one night's housekeeping, and a
  // second instance sweeping orphans while the first audits the store would
  // be measuring a moving target.
  job = new Cron("22 4 * * *", async () => {
    try {
      await runExclusive("retention", nightlyHousekeeping);
    } catch (error) {
      console.error("[retention] nightly lock failed:", error);
    }
  });
  console.log(
    `[retention] daily sweep armed (history: ${env.HISTORY_RETENTION_DAYS || "off"}d, actions: ${env.ACTIONS_RETENTION_DAYS || "off"}d, timings: ${env.TIMINGS_RETENTION_DAYS || "off"}d)`,
  );
}

/** The nightly pass `startRetention` arms. Each stage fails on its own. */
async function nightlyHousekeeping(): Promise<void> {
  try {
    const { historyDeleted, actionsDeleted, timingsDeleted, bandwidthDeleted } =
      await runRetentionSweep();
    if (historyDeleted > 0 || actionsDeleted > 0 || timingsDeleted > 0 || bandwidthDeleted > 0)
      console.log(
        `[retention] pruned ${historyDeleted} history snapshot(s), ${actionsDeleted} action log(s), ` +
          `${timingsDeleted} page timing(s), ${bandwidthDeleted} bandwidth day(s)`,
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
  // And last, the reconciliation: what the store actually holds, versus what
  // we think it holds. After the sweep on purpose — the sweep is what makes
  // the store agree with the records, so measuring first would record a
  // figure that was already stale by the time it was written.
  try {
    const audit = await runStorageAudit();
    console.log(
      `[storage] audited ${audit.workspaces} workspace(s): ${audit.objects} object(s), ` +
        `${Math.round(audit.bytes / 1024 / 1024)} MB, ${audit.marked} newly unreferenced, ` +
        `${audit.aborted} incomplete upload(s) aborted, ${audit.failed} failed`,
    );
  } catch (error) {
    console.error("[storage] audit failed:", error);
  }
}

export function stopRetention(): void {
  job?.stop();
  job = null;
}
