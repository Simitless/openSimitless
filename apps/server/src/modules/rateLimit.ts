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
