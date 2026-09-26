/**
 * Liveness and readiness are different questions, and a load balancer needs
 * both answered.
 *
 * `/api/health` is liveness: the process is up and serving HTTP. It touches
 * nothing, on purpose — an orchestrator that restarts containers on a failed
 * liveness probe would otherwise restart every instance at once the moment
 * Postgres blinked, which turns a database hiccup into an outage.
 *
 * `/api/ready` is readiness: should traffic come here *now*? No, if the
 * control database (or Redis, when configured) cannot be reached — every
 * request would fail anyway — and no once shutdown has begun, so a balancer
 * stops routing to an instance before it stops listening rather than after.
 */
import { Redis } from "ioredis";
import { env } from "../config";
import { controlSql } from "../db/control";

let draining = false;

/** Called first thing on SIGTERM: from here on this instance is not ready. */
export function beginDraining(): void {
  draining = true;
}

export function isDraining(): boolean {
  return draining;
}

export type CheckResult = "ok" | "failed" | "skipped";

export interface Readiness {
  status: 200 | 503;
  body: { ok: boolean; draining: boolean; checks: Record<string, CheckResult> };
}

/**
 * The verdict, from what was observed. Pure, so the rules are tested without
 * a database: draining wins over everything, a skipped check (Redis on a
 * deployment without it) is not a failure, and any failed check is.
 *
 * The body names checks, never errors. This endpoint is unauthenticated, and
 * a connection error is a description of the network behind the server.
 */
export function readinessVerdict(input: {
  draining: boolean;
  checks: Record<string, CheckResult>;
}): Readiness {
  const failed = Object.values(input.checks).includes("failed");
  const ok = !input.draining && !failed;
  return {
    status: ok ? 200 : 503,
    body: { ok, draining: input.draining, checks: input.checks },
  };
}

/** A probe that hangs is a failed probe: balancers time out at a few seconds. */
const CHECK_TIMEOUT_MS = 2_000;

async function probe(name: string, check: () => Promise<unknown>): Promise<CheckResult> {
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      check(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("timed out")), CHECK_TIMEOUT_MS);
      }),
    ]);
    return "ok";
  } catch (error) {
    console.error(`[ready] ${name} check failed:`, (error as Error).message);
    return "failed";
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Its own Redis client rather than one of the lock stores': those are private
 * to their modules and built on first use, and a readiness check that quietly
 * created a lock store would be a surprising side effect of being probed.
 */
let redis: Redis | undefined;
function readinessRedis(url: string): Redis {
  if (!redis) {
    redis = new Redis(url, { maxRetriesPerRequest: 1, lazyConnect: false });
    // Reported through the probe's answer; the other clients already log.
    redis.on("error", () => {});
  }
  return redis;
}

export async function checkReadiness(): Promise<Readiness> {
  // Once draining, the pools are about to close: answering from them would
  // only race the shutdown, and the answer is already known.
  if (draining) return readinessVerdict({ draining: true, checks: {} });
  const redisUrl = env.REDIS_URL;
  const [database, cache] = await Promise.all([
    probe("control database", () => controlSql`SELECT 1`),
    redisUrl
      ? probe("redis", () => readinessRedis(redisUrl).ping())
      : Promise.resolve<CheckResult>("skipped"),
  ]);
  return readinessVerdict({ draining: false, checks: { database, redis: cache } });
}

export async function closeReadiness(): Promise<void> {
  await redis?.quit().catch(() => {});
  redis = undefined;
}
