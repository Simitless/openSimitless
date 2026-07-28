import { Cron } from "croner";
import { eq } from "drizzle-orm";
import { Redis } from "ioredis";
import { dataSchema } from "@simitless/core";
import { env } from "../../config";
import { dataDbForWorkspace, forEachWorkspace } from "../../db/routing";
import { runWorkflow } from "./engine";

const { workflows } = dataSchema;

const SCAN_INTERVAL_MS = 60_000;

interface ScheduledRow {
  id: string;
  workspaceId: string;
  appId: string;
  name: string;
  enabled: boolean;
  trigger: { kind: string; typeId?: string; cron?: string };
  actions: { kind: string; config: Record<string, unknown> }[];
}

/** Last fire time per workflow id, so a scan never double-fires a minute. */
const lastFired = new Map<string, number>();

/** Exported for tests: does `cronExpression` fire in (since, now]? */
export function isDue(cronExpression: string, since: number, now: number): boolean {
  try {
    const cron = new Cron(cronExpression);
    const next = cron.nextRun(new Date(since));
    return next !== null && next.getTime() <= now;
  } catch {
    return false; // invalid expression — never fires
  }
}

/**
 * Multi-instance dedup (M20b): with Redis configured, only the instance that
 * wins the per-minute lock scans — others skip, so scheduled workflows fire
 * exactly once across a fleet. Without Redis (single instance), always scan.
 */
let dedupRedis: Redis | null | undefined;
async function acquireScanSlot(now: number): Promise<boolean> {
  if (!env.REDIS_URL) return true;
  if (dedupRedis === undefined) {
    dedupRedis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 2 });
    dedupRedis.on("error", (error) =>
      console.error("[workflows] scheduler redis error:", error.message),
    );
  }
  try {
    const minute = Math.floor(now / SCAN_INTERVAL_MS);
    const granted = await dedupRedis!.set(`simitless:sched:${minute}`, "1", "EX", 90, "NX");
    return granted === "OK";
  } catch {
    return true; // Redis down — better to double-fire than never fire
  }
}

async function scan(): Promise<void> {
  const now = Date.now();
  if (!(await acquireScanSlot(now))) return;
  await forEachWorkspace(async (_workspaceId, db) => {
    const rows = (await db
      .select()
      .from(workflows)
      .where(eq(workflows.enabled, true))) as unknown as ScheduledRow[];
    for (const workflow of rows) {
      if (workflow.trigger.kind !== "schedule" || !workflow.trigger.cron) continue;
      const since = lastFired.get(workflow.id) ?? now - SCAN_INTERVAL_MS;
      if (!isDue(workflow.trigger.cron, since, now)) continue;
      lastFired.set(workflow.id, now);
      await runWorkflow(
        workflow,
        {
          workspaceId: workflow.workspaceId,
          appId: workflow.appId,
          typeId: workflow.trigger.typeId ?? "",
          data: { now: new Date(now).toISOString() },
          depth: 1, // scheduled runs never cascade into event workflows
        },
        // The sweep's connection is single-use and closed when this workspace
        // is done; a workflow run outlives that, so it takes the workspace's
        // pooled connection instead.
        await dataDbForWorkspace(workflow.workspaceId),
      ).catch((error) => console.error(`[workflows] scheduled "${workflow.name}" failed:`, error));
    }
  });
}

let timer: NodeJS.Timeout | null = null;

/** Start the cron scanner (legacy scheduled workflows). Call once at boot. */
export function startWorkflowScheduler(): void {
  if (timer) return;
  timer = setInterval(() => void scan().catch(() => {}), SCAN_INTERVAL_MS);
  timer.unref(); // never keep the process alive just for the scheduler
}

export function stopWorkflowScheduler(): void {
  if (timer) clearInterval(timer);
  timer = null;
}
