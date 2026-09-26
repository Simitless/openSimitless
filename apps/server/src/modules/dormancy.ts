import { Cron } from "croner";
import { eq, max } from "drizzle-orm";
import { controlSchema } from "@simitless/core";
import { env } from "../config";
import { controlDb } from "../db/control";
import { deleteUserAccount } from "./accounts";
import { sendMail } from "./email";
import { runExclusive } from "./jobLock";

/**
 * B23 P2 — dormant-account cycle (legacy usersAutoDeletion): mark-then-
 * delete with a warning email in between. OFF by default; opt-in via
 * DORMANT_ACCOUNT_DAYS (legacy ~300) with DORMANT_DELETE_GRACE_DAYS
 * between warning and deletion (legacy ~60).
 *
 * "Activity" is the freshest of the account's own updates and its newest
 * session touch. Accounts flagged `undeletable` are never swept; deletion
 * reuses deleteUserAccount, so the same ownership rules as self-deletion
 * apply — a last owner of a shared workspace is skipped, not force-purged.
 */

export type DormancyAction = "none" | "warn" | "delete" | "clear";

/** Pure decision for one account; the sweep does the IO around it. */
export function dormancyAction(
  lastActiveAt: Date,
  notifiedAt: Date | null,
  now: Date,
  dormantDays: number,
  graceDays: number,
): DormancyAction {
  if (dormantDays <= 0) return "none";
  const dormantSince = new Date(now.getTime() - dormantDays * 24 * 3600 * 1000);
  const dormant = lastActiveAt < dormantSince;
  if (!dormant) return notifiedAt ? "clear" : "none";
  if (!notifiedAt) return "warn";
  const graceEnds = new Date(notifiedAt.getTime() + graceDays * 24 * 3600 * 1000);
  return now >= graceEnds ? "delete" : "none";
}

function warningMail(email: string, name: string, graceDays: number) {
  const subject = "Your Simitless account is inactive and scheduled for deletion";
  const text = `Hello ${name || email},\n\nYour Simitless account has been inactive for a long time. To keep storage honest on this server, inactive accounts are deleted after a warning period.\n\nIf you want to keep your account and its data, simply sign in within the next ${graceDays} days — that resets the clock and nothing is removed.\n\nIf you do nothing, the account and the workspaces only it owns will be permanently deleted.\n`;
  return { to: email, subject, text };
}

export async function runDormancySweep(now = new Date()): Promise<{
  warned: number;
  deleted: number;
  cleared: number;
  skipped: number;
}> {
  const result = { warned: 0, deleted: 0, cleared: 0, skipped: 0 };
  if (env.DORMANT_ACCOUNT_DAYS <= 0) return result;
  const { users, sessions } = controlSchema;

  const rows = await controlDb
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      updatedAt: users.updatedAt,
      dormantNotifiedAt: users.dormantNotifiedAt,
      undeletable: users.undeletable,
      lastSessionAt: max(sessions.updatedAt),
    })
    .from(users)
    .leftJoin(sessions, eq(sessions.userId, users.id))
    .groupBy(users.id);

  for (const row of rows) {
    if (row.undeletable) continue;
    const lastActive =
      row.lastSessionAt && row.lastSessionAt > row.updatedAt ? row.lastSessionAt : row.updatedAt;
    const action = dormancyAction(
      lastActive,
      row.dormantNotifiedAt,
      now,
      env.DORMANT_ACCOUNT_DAYS,
      env.DORMANT_DELETE_GRACE_DAYS,
    );
    if (action === "warn") {
      // Warning first, flag after — a failed send must not start the clock.
      try {
        await sendMail(warningMail(row.email, row.name, env.DORMANT_DELETE_GRACE_DAYS));
        await controlDb.update(users).set({ dormantNotifiedAt: now }).where(eq(users.id, row.id));
        result.warned++;
      } catch {
        result.skipped++;
      }
    } else if (action === "clear") {
      await controlDb.update(users).set({ dormantNotifiedAt: null }).where(eq(users.id, row.id));
      result.cleared++;
    } else if (action === "delete") {
      try {
        await deleteUserAccount(row.id);
        result.deleted++;
      } catch {
        // Last owner of a shared workspace etc. — protected, not forced.
        result.skipped++;
      }
    }
  }
  return result;
}

let job: Cron | null = null;

/** Daily, shortly after the retention sweep (04:52). No-op when disabled. */
export function startDormancy(): void {
  if (env.DORMANT_ACCOUNT_DAYS <= 0) return;
  job = new Cron("52 4 * * *", async () => {
    try {
      // The job that most needs to run once: two instances would each send
      // the same deletion warning, and race each other deleting the account.
      const run = await runExclusive("dormancy", () => runDormancySweep());
      if (!run.ran) return;
      const { warned, deleted, cleared, skipped } = run.value;
      if (warned || deleted || cleared || skipped)
        console.log(
          `[dormancy] warned ${warned}, deleted ${deleted}, cleared ${cleared}, skipped ${skipped}`,
        );
    } catch (error) {
      console.error("[dormancy] sweep failed:", error);
    }
  });
  console.log(
    `[dormancy] daily sweep armed (dormant after ${env.DORMANT_ACCOUNT_DAYS}d, delete ${env.DORMANT_DELETE_GRACE_DAYS}d after warning)`,
  );
}

export function stopDormancy(): void {
  job?.stop();
  job = null;
}
