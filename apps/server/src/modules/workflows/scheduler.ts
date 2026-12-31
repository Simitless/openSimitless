import type { WorkflowEvent } from "@simitless/plugin-sdk";
import { Redis } from "ioredis";
import { env } from "../../config";
import { dataDbForWorkspace, readAcrossWorkspaces } from "../../db/routing";
import { registry } from "../../plugins";
import { leaderLock } from "../jobLock";
import { workspaceZones, zoneIn } from "../requestZone";
import { eachOf, planEach, runForEach } from "./each";
import { runData, runWorkflow } from "./engine";

const SCAN_INTERVAL_MS = 60_000;

interface ScheduledRow {
  id: string;
  workspaceId: string;
  appId: string;
  name: string;
  enabled: boolean;
  trigger: {
    kind: string;
    typeId?: string;
    cron?: string;
    each?: unknown;
    [key: string]: unknown;
  };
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

/**
 * Every enabled workflow of one workspace, as a `SELECT` for
 * `readAcrossWorkspaces`, with the columns named as the scan reads them.
 * Exported for tests.
 */
export function enabledWorkflowsSelect(from: string): string {
  return `SELECT id, workspace_id AS "workspaceId", app_id AS "appId", name, enabled, trigger, actions FROM ${from} WHERE enabled`;
}

/**
 * B118 — the scan reads every workspace's workflows in a few statements, and
 * opens a workspace's connection only to run something that is due.
 *
 * It used to visit each workspace in turn (`forEachWorkspace`): a connection
 * opened, one `SELECT`, the connection closed, per tenant, every minute. That
 * was 24 seconds for 582 workspaces on an idle machine, to learn that almost
 * nothing was due. Workspaces are visited in the order they were made, so the
 * newest fired last: a run could land a minute and a half after its minute,
 * and the sweep passed the scan interval itself at about 1,450 workspaces.
 * And a workspace whose connection could not be had was skipped without a
 * word, its run lost with it.
 *
 * Which workflows are due is decided exactly as before; only how they are
 * found changed.
 */
async function scan(): Promise<void> {
  const now = Date.now();
  if (!(await acquireScanSlot(now))) return;
  // Read once a scan, for every workspace: a schedule is read on its
  // workspace's clock (#390), and asking per workspace would be a
  // control-plane query each, every minute.
  const zones = await workspaceZones();
  const unreadable: string[] = [];
  const rows = await readAcrossWorkspaces<ScheduledRow & Record<string, unknown>>(
    "workflows",
    enabledWorkflowsSelect,
    (workspaceId) => unreadable.push(workspaceId),
  );
  if (unreadable.length > 0) {
    // Said, because for this caller a workspace left out is a run that did
    // not happen. Not retried: the next scan asks about the next minute, and
    // a table that cannot be read is almost always a workspace being made or
    // deleted, which has nothing scheduled worth chasing.
    console.error(
      `[workflows] schedule scan could not read ${unreadable.length} workspace(s), whose runs this minute are skipped: ${unreadable.slice(0, 5).join(", ")}${unreadable.length > 5 ? ", …" : ""}`,
    );
  }
  for (const workflow of rows) {
    const trigger = registry.getWorkflowTrigger(workflow.trigger.kind);
    const since = lastFired.get(workflow.id) ?? now - SCAN_INTERVAL_MS;
    if (!dueNow(workflow.trigger, since, now, zoneIn(zones, workflow.workspaceId))) continue;
    lastFired.set(workflow.id, now);
    const event: WorkflowEvent = {
      kind: workflow.trigger.kind,
      at: now,
      workspaceId: workflow.workspaceId,
      appId: workflow.appId,
      typeId: workflow.trigger.typeId,
    };
    const context = {
      workspaceId: workflow.workspaceId,
      appId: workflow.appId,
      typeId: workflow.trigger.typeId ?? "",
      data: runData(trigger, workflow.trigger, event, {}),
      depth: 1, // scheduled runs never cascade into event workflows
    };
    // The workspace's pooled connection, opened only now that there is
    // something to run in it.
    const connection = await dataDbForWorkspace(workflow.workspaceId);
    const failed = (error: unknown) =>
      console.error(`[workflows] scheduled "${workflow.name}" failed:`, error);
    if (eachOf(workflow.trigger)) {
      // Not waited for: a thousand records with a webhook each would hold up
      // every other workspace's schedule for as long as they took.
      void planEach(workflow, context, connection)
        .then(async (plan) => {
          if ("error" in plan) failed(plan.error);
          else await runForEach(workflow, context, connection, plan);
        })
        .catch(failed);
      continue;
    }
    await runWorkflow(workflow, context, connection).catch(failed);
  }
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
