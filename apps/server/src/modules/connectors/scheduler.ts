import { dataSchema } from "@simitless/core";
import { dueIn } from "@simitless/workflow-triggers";
import { Cron } from "croner";
import { Redis } from "ioredis";
import { env } from "../../config";
import { forEachWorkspace } from "../../db/routing";
import { registry } from "../../plugins";
import { leaderLock } from "../jobLock";
import { workspaceZones, zoneIn } from "../requestZone";
import { fieldsOfType } from "./fields";
import { type SyncableConnector, syncConnector } from "./sync";

const { connectors } = dataSchema;

const SCAN_INTERVAL_MS = 60_000;

/**
 * Whether a connector's `config.schedule` (a cron expression, same field kind
 * as a workflow's `schedule` trigger) is due to fire in `(since, now]`.
 * Exported for tests. `since` is the connector's `lastSyncAt` — unlike the
 * workflow scanner, there is no separate "last fired" bookkeeping to keep in
 * sync with reality, because a connector's own sync timestamp already IS
 * that fact, persisted rather than held in an in-memory map that a restart
 * would forget.
 *
 * Read on the workspace's clock, `zone`, and through the schedule trigger's
 * own `dueIn`, so a sync schedule and a workflow schedule cannot disagree
 * about what "0 9 * * *" means, or about the two clock-change days (#390).
 */
export function connectorDueNow(
  config: Record<string, unknown>,
  since: number,
  now: number,
  zone: string,
): boolean {
  const cron = typeof config.schedule === "string" ? config.schedule : null;
  if (!cron) return false;
  try {
    return dueIn(new Cron(cron, { timezone: zone }), since, now);
  } catch {
    return false; // an invalid expression never fires, rather than throwing every minute
  }
}

/**
 * Multi-instance dedup, identical in shape to the workflow scanner's —
 * including its Postgres leader lock when Redis is absent or down.
 */
const leader = leaderLock("connectorScheduler");
let dedupRedis: Redis | null | undefined;
async function acquireScanSlot(now: number): Promise<boolean> {
  if (!env.REDIS_URL) return leader.isLeader();
  if (dedupRedis === undefined) {
    dedupRedis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 2 });
    dedupRedis.on("error", (error) =>
      console.error("[connectors] scheduler redis error:", error.message),
    );
  }
  try {
    const minute = Math.floor(now / SCAN_INTERVAL_MS);
    const granted = await dedupRedis!.set(`simitless:connsched:${minute}`, "1", "EX", 90, "NX");
    return granted === "OK";
  } catch {
    return leader.isLeader(); // Redis down — Postgres still decides who syncs
  }
}

async function scan(): Promise<void> {
  const now = Date.now();
  if (!(await acquireScanSlot(now))) return;
  const zones = await workspaceZones();
  await forEachWorkspace(async (workspaceId, db) => {
    const zone = zoneIn(zones, workspaceId);
    const rows = (await db.select().from(connectors)) as unknown as (SyncableConnector & {
      lastSyncAt: Date | null;
    })[];
    for (const connector of rows) {
      const since = (connector.lastSyncAt ?? new Date(0)).getTime();
      if (!connectorDueNow(connector.config, since, now, zone)) continue;
      try {
        const fields = await fieldsOfType(db, workspaceId, connector.typeId);
        await syncConnector(db, registry, connector, fields);
      } catch (error) {
        console.error(`[connectors] scheduled sync "${connector.id}" failed:`, error);
      }
    }
  });
}

let timer: NodeJS.Timeout | null = null;

/** Start the connector cron scanner (M39 P2). Call once at boot. */
export function startConnectorScheduler(): void {
  if (timer) return;
  timer = setInterval(() => void scan().catch(() => {}), SCAN_INTERVAL_MS);
  timer.unref(); // never keep the process alive just for the scheduler
}

export function stopConnectorScheduler(): void {
  if (timer) clearInterval(timer);
  timer = null;
  void leader.release();
}
