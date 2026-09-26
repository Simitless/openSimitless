/**
 * Shared fixed-window rate limiter for public (unauthenticated) endpoints.
 *
 * In-memory by default; set REDIS_URL to share counters across API instances —
 * the same store model as the edit locks. An in-process Map is not a real limit
 * behind a load balancer (each node counts separately) and resets on restart,
 * which is exactly what an abuser exploits, so anything guarding a public
 * endpoint should use this rather than a local counter.
 */
import { Redis } from "ioredis";
import { env } from "../config";

export interface RateLimitResult {
  /** True when the caller has exceeded the window's allowance. */
  limited: boolean;
  /** Hits recorded in the current window (including this one). */
  count: number;
}

interface RateLimitStore {
  hit(key: string, windowMs: number, max: number): Promise<RateLimitResult>;
}

// ---- in-memory store (single node) ----------------------------------------
const memoryHits = new Map<string, number[]>();

const memoryStore: RateLimitStore = {
  async hit(key, windowMs, max) {
    const now = Date.now();
    const recent = (memoryHits.get(key) ?? []).filter((at) => now - at < windowMs);
    if (recent.length >= max) {
      memoryHits.set(key, recent);
      return { limited: true, count: recent.length };
    }
    recent.push(now);
    memoryHits.set(key, recent);
    return { limited: false, count: recent.length };
  },
};

// ---- Redis store (multi node) ----------------------------------------------
function redisStore(url: string): RateLimitStore {
  const redis = new Redis(url, { lazyConnect: false, maxRetriesPerRequest: 2 });
  redis.on("error", (error) => console.error("[rate-limit] redis error:", error.message));
  return {
    async hit(key, windowMs, max) {
      const bucket = `simitless:rl:${key}:${Math.floor(Date.now() / windowMs)}`;
      try {
        // INCR + EXPIRE on first hit = fixed window shared across instances.
        const count = await redis.incr(bucket);
        if (count === 1) await redis.pexpire(bucket, windowMs);
        return { limited: count > max, count };
      } catch (error) {
        // Never let a Redis blip take down a public endpoint; fail open but log.
        console.error("[rate-limit] falling back to memory:", (error as Error).message);
        return memoryStore.hit(key, windowMs, max);
      }
    },
  };
}

const store: RateLimitStore = env.REDIS_URL ? redisStore(env.REDIS_URL) : memoryStore;

/**
 * Record a hit for `key` and report whether it exceeds `max` per `windowMs`.
 * Keys should namespace the endpoint, e.g. `portal-signup:<ip>`.
 */
export function rateLimit(key: string, windowMs: number, max: number): Promise<RateLimitResult> {
  return store.hit(key, windowMs, max);
}

/**
 * Enforce one limit inside a route: records the hit and, when the caller is
 * over budget, sends **429** with a `Retry-After` header and returns true so
 * the handler can `return`.
 *
 * `max <= 0` disables the limit (the env convention across the platform).
 *
 * Buckets are keyed by client IP, which is only meaningful if the server can
 * see the real one — see `TRUST_PROXY`. Behind an unconfigured proxy every
 * request shares the proxy's address, so a limit meant per visitor would
 * throttle everyone together; that is a deployment error, not a reason to
 * skip the limit, so we still enforce it and let the misconfiguration show.
 */
export async function tooManyRequests(
  request: { ip: string },
  reply: {
    header: (name: string, value: string | number) => unknown;
    code: (status: number) => { send: (body: unknown) => unknown };
  },
  options: { bucket: string; windowMs: number; max: number; message?: string },
): Promise<boolean> {
  if (options.max <= 0) return false;
  const { limited } = await rateLimit(
    `${options.bucket}:${request.ip}`,
    options.windowMs,
    options.max,
  );
  if (!limited) return false;
  reply.header("Retry-After", Math.ceil(options.windowMs / 1000));
  reply.code(429).send({
    error: options.message ?? "too many requests — please try again later",
  });
  return true;
}

/**
 * Enforce several buckets at once — an address AND an account (L1).
 *
 * Every bucket is hit before deciding, rather than stopping at the first that
 * is full: an attacker already refused by address must still be spending the
 * account's allowance, or rotating addresses would reset it.
 */
export async function tooManyAttempts(
  reply: {
    header: (name: string, value: string | number) => unknown;
    code: (status: number) => { send: (body: unknown) => unknown };
  },
  buckets: { key: string; max: number }[],
  windowMs: number,
): Promise<boolean> {
  if (buckets.length === 0) return false;
  const results = await Promise.all(
    buckets.map((bucket) => rateLimit(bucket.key, windowMs, bucket.max)),
  );
  if (!results.some((result) => result.limited)) return false;
  reply.header("Retry-After", Math.ceil(windowMs / 1000));
  reply.code(429).send({ error: "too many attempts — please wait a few minutes and try again" });
  return true;
}

/** Windows used by the abuse-protection limits, so the units stay in one place. */
export const HOUR_MS = 60 * 60 * 1000;
export const MINUTE_MS = 60 * 1000;
