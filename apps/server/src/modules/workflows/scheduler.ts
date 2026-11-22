import { dataSchema } from "@simitless/core";
import type { WorkflowEvent } from "@simitless/plugin-sdk";
import { eq } from "drizzle-orm";
import { Redis } from "ioredis";
import { env } from "../../config";
import { dataDbForWorkspace, forEachWorkspace } from "../../db/routing";
import { registry } from "../../plugins";
import { leaderLock } from "../jobLock";
import { workspaceZones, zoneIn } from "../requestZone";
import { runData, runWorkflow } from "./engine";

const { workflows } = dataSchema;

const SCAN_INTERVAL_MS = 60_000;

interface ScheduledRow {
  id: string;
  workspaceId: string;
  appId: string;
  name: string;
  enabled: boolean;
  trigger: { kind: string; typeId?: string; cron?: string; [key: string]: unknown };
  actions: { kind: string; config: Record<string, unknown> }[];
}

/** Last fire time per workflow id, so a scan never double-fires a minute. */
const lastFired = new Map<string, number>();

/**
 * Multi-instance dedup (M20b): with Redis configured, only the instance that
 * wins the per-minute lock scans — others skip, so scheduled workflows fire
 * exactly once across a fleet.
 *
 * Without Redis, or with Redis unreachable, the answer is a Postgres leader
 * lock rather than "always scan". Both of those used to scan on every
 * instance, on the theory that double-firing beats never firing — but a
 * fleet without Redis is not the same thing as a single instance, and a
 * scheduled workflow that sends an email or posts a webhook once per
 * instance is a visible bug, not a safe default. The leader lock needs
 * nothing that is not already there: an instance that cannot reach Postgres
 * could not have scanned anyway.
 */
const leader = leaderLock("workflowScheduler");
let dedupRedis: Redis | null | undefined;
async function acquireScanSlot(now: number): Promise<boolean> {
  if (!env.REDIS_URL) return leader.isLeader();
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
    return leader.isLeader(); // Redis down — Postgres still decides who scans
  }
}

/**
 * Should this workflow fire in `(since, now]`? Exported for tests.
 *
 * A time-driven trigger is one that can answer "are you due?" — the scan no
 * longer knows the word "schedule", so a package shipping an
 * every-other-Tuesday or a business-hours trigger is scanned too, and a
 * workflow whose kind no plugin claims is quietly never scanned rather than
 * throwing once a minute.
 */
export function dueNow(
  trigger: { kind: string; [key: string]: unknown },
  since: number,
  now: number,
  zone: string,
): boolean {
  const plugin = registry.getWorkflowTrigger(trigger.kind);
  return Boolean(plugin?.isDue?.(trigger, { since, now, zone }));
}

async function scan(): Promise<void> {
  const now = Date.now();
  if (!(await acquireScanSlot(now))) return;
  // Read once a scan, for every workspace: a schedule is read on its
  // workspace's clock (#390), and asking per workspace would be a
  // control-plane query each, every minute.
  const zones = await workspaceZones();
  await forEachWorkspace(async (workspaceId, db) => {
    const zone = zoneIn(zones, workspaceId);
    const rows = (await db
      .select()
      .from(workflows)
      .where(eq(workflows.enabled, true))) as unknown as ScheduledRow[];
    for (const workflow of rows) {
      const trigger = registry.getWorkflowTrigger(workflow.trigger.kind);
      const since = lastFired.get(workflow.id) ?? now - SCAN_INTERVAL_MS;
      if (!dueNow(workflow.trigger, since, now, zone)) continue;
      lastFired.set(workflow.id, now);
      const event: WorkflowEvent = {
        kind: workflow.trigger.kind,
        at: now,
        workspaceId: workflow.workspaceId,
        appId: workflow.appId,
        typeId: workflow.trigger.typeId,
      };
      await runWorkflow(
        workflow,
        {
          workspaceId: workflow.workspaceId,
          appId: workflow.appId,
          typeId: workflow.trigger.typeId ?? "",
          data: runData(trigger, workflow.trigger, event, {}),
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
  void leader.release();
}
