/**
 * Field-level edit locks (legacy tools/fieldLocker + editLocks): ephemeral,
 * per (entry × field) presence — a user focusing a field holds it so peers see
 * "🔒 Name" and can't edit it concurrently. Distinct from the whole-entry soft
 * lock (locks.ts). In-memory by default; set REDIS_URL to share locks across
 * server instances (matching the entry-lock store), so two users on different
 * nodes don't both "acquire" the same field. Advisory: the actual write is
 * still ACL- and validation-enforced.
 */
import { Redis } from "ioredis";
import { env } from "../../config";

const TTL_MS = 30_000;

export interface FieldLockResult {
  holderId: string;
  acquired: boolean;
}

interface FieldLockStore {
  acquire(entryId: string, fieldId: string, userId: string): Promise<FieldLockResult>;
  release(entryId: string, fieldId: string, userId: string): Promise<void>;
  forEntry(entryId: string): Promise<Record<string, string>>;
}

// ---- in-memory store (single node) ----------------------------------------
interface MemoryLock {
  userId: string;
  expiresAt: number;
}
const memoryLocks = new Map<string, MemoryLock>(); // key: `${entryId}:${fieldId}`
const keyOf = (entryId: string, fieldId: string) => `${entryId}:${fieldId}`;

function sweep(): void {
  const now = Date.now();
  for (const [key, lock] of memoryLocks) {
    if (lock.expiresAt <= now) memoryLocks.delete(key);
  }
}

const memoryStore: FieldLockStore = {
  async acquire(entryId, fieldId, userId) {
    sweep();
    const key = keyOf(entryId, fieldId);
    const existing = memoryLocks.get(key);
    if (existing && existing.userId !== userId && existing.expiresAt > Date.now()) {
      return { holderId: existing.userId, acquired: false };
    }
    memoryLocks.set(key, { userId, expiresAt: Date.now() + TTL_MS });
    return { holderId: userId, acquired: true };
  },
  async release(entryId, fieldId, userId) {
    const key = keyOf(entryId, fieldId);
    const existing = memoryLocks.get(key);
    if (existing && existing.userId === userId) memoryLocks.delete(key);
  },
  async forEntry(entryId) {
    sweep();
    const prefix = `${entryId}:`;
    const out: Record<string, string> = {};
    for (const [key, lock] of memoryLocks) {
      if (key.startsWith(prefix)) out[key.slice(prefix.length)] = lock.userId;
    }
    return out;
  },
};

// ---- Redis store (multi node) ----------------------------------------------
function redisStore(url: string): FieldLockStore {
  const redis = new Redis(url, { lazyConnect: false, maxRetriesPerRequest: 2 });
  redis.on("error", (error) => console.error("[field-locks] redis error:", error.message));
  const key = (entryId: string, fieldId: string) => `simitless:flock:${entryId}:${fieldId}`;
  return {
    async acquire(entryId, fieldId, userId) {
      const k = key(entryId, fieldId);
      const set = await redis.set(k, userId, "PX", TTL_MS, "NX");
      if (set === "OK") return { holderId: userId, acquired: true };
      const holder = await redis.get(k);
      if (holder === userId || holder === null) {
        await redis.set(k, userId, "PX", TTL_MS);
        return { holderId: userId, acquired: true };
      }
      return { holderId: holder, acquired: false };
    },
    async release(entryId, fieldId, userId) {
      const k = key(entryId, fieldId);
      const holder = await redis.get(k);
      if (holder === userId) await redis.del(k);
    },
    async forEntry(entryId) {
      // Field-lock keyspace is tiny (only actively-focused fields), scanned by
      // the entry's key prefix. SCAN (not KEYS) to avoid blocking Redis.
      const out: Record<string, string> = {};
      const prefix = `simitless:flock:${entryId}:`;
      let cursor = "0";
      do {
        const [next, keys] = await redis.scan(cursor, "MATCH", `${prefix}*`, "COUNT", 100);
        cursor = next;
        if (keys.length > 0) {
          const values = await redis.mget(keys);
          keys.forEach((k, i) => {
            const holder = values[i];
            if (holder) out[k.slice(prefix.length)] = holder;
          });
        }
      } while (cursor !== "0");
      return out;
    },
  };
}

const store: FieldLockStore = env.REDIS_URL ? redisStore(env.REDIS_URL) : memoryStore;

/** Acquire or renew the lock on one field. Fails (acquired:false) if held by another. */
export function acquireFieldLock(
  entryId: string,
  fieldId: string,
  userId: string,
): Promise<FieldLockResult> {
  return store.acquire(entryId, fieldId, userId);
}

/** Release the lock — only the holder can. */
export function releaseFieldLock(
  entryId: string,
  fieldId: string,
  userId: string,
): Promise<void> {
  return store.release(entryId, fieldId, userId);
}

/** Snapshot of every held field lock for one entry: fieldId → holder userId. */
export function fieldLocksForEntry(entryId: string): Promise<Record<string, string>> {
  return store.forEntry(entryId);
}
