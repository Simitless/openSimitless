/**
 * Soft edit locks (legacy editlocks): advisory, TTL-based. In-memory by
 * default; set REDIS_URL to share locks across server instances (M20).
 * Locks expire on their own; releasing is a courtesy, not a requirement.
 */
import { Redis } from "ioredis";
import { env } from "../../config";

const TTL_MS = 30_000;

export interface LockResult {
  holderId: string;
  acquired: boolean;
}

interface LockStore {
  acquire(entryId: string, userId: string): Promise<LockResult>;
  release(entryId: string, userId: string): Promise<void>;
  holder(entryId: string): Promise<string | null>;
}

// ---- in-memory store (single node) ----------------------------------------
interface MemoryLock {
  userId: string;
  expiresAt: number;
}
const memoryLocks = new Map<string, MemoryLock>();

function sweep(): void {
  const now = Date.now();
  for (const [entryId, lock] of memoryLocks) {
    if (lock.expiresAt <= now) memoryLocks.delete(entryId);
  }
}

const memoryStore: LockStore = {
  async acquire(entryId, userId) {
    sweep();
    const existing = memoryLocks.get(entryId);
    if (existing && existing.userId !== userId && existing.expiresAt > Date.now()) {
      return { holderId: existing.userId, acquired: false };
    }
    memoryLocks.set(entryId, { userId, expiresAt: Date.now() + TTL_MS });
    return { holderId: userId, acquired: true };
  },
  async release(entryId, userId) {
    const existing = memoryLocks.get(entryId);
    if (existing && existing.userId === userId) memoryLocks.delete(entryId);
  },
  async holder(entryId) {
    sweep();
    return memoryLocks.get(entryId)?.userId ?? null;
  },
};

// ---- Redis store (multi node) ----------------------------------------------
function redisStore(url: string): LockStore {
  const redis = new Redis(url, { lazyConnect: false, maxRetriesPerRequest: 2 });
  redis.on("error", (error) => console.error("[locks] redis error:", error.message));
  const key = (entryId: string) => `simitless:lock:${entryId}`;
  return {
    async acquire(entryId, userId) {
      // NX sets only when free; on conflict renew if we already hold it.
      const set = await redis.set(key(entryId), userId, "PX", TTL_MS, "NX");
      if (set === "OK") return { holderId: userId, acquired: true };
      const holder = await redis.get(key(entryId));
      if (holder === userId || holder === null) {
        await redis.set(key(entryId), userId, "PX", TTL_MS);
        return { holderId: userId, acquired: true };
      }
      return { holderId: holder, acquired: false };
    },
    async release(entryId, userId) {
      const holder = await redis.get(key(entryId));
      if (holder === userId) await redis.del(key(entryId));
    },
    async holder(entryId) {
      return redis.get(key(entryId));
    },
  };
}

const store: LockStore = env.REDIS_URL ? redisStore(env.REDIS_URL) : memoryStore;

/** Acquire or renew. Returns the holder — callers compare with their own id. */
export function acquireLock(entryId: string, userId: string): Promise<LockResult> {
  return store.acquire(entryId, userId);
}

export function releaseLock(entryId: string, userId: string): Promise<void> {
  return store.release(entryId, userId);
}

export function lockHolder(entryId: string): Promise<string | null> {
  return store.holder(entryId);
}
