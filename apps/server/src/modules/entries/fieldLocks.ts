/**
 * Field-level edit locks (legacy tools/fieldLocker + editLocks): ephemeral,
 * per (entry × field) presence — a user focusing or drafting a field holds it
 * so peers see "🔒 Name" and can't edit it concurrently. Distinct from the
 * whole-entry soft lock (locks.ts). In-memory by default; set REDIS_URL to
 * share locks across server instances (matching the entry-lock store), so two
 * users on different nodes don't both "acquire" the same field. Advisory: the
 * actual write is still ACL- and validation-enforced.
 *
 * **B47 — the key carries the workspace and the table.** It used to be
 * `flock:<entryId>:<fieldId>`, which answers "what is locked on this record"
 * and nothing else. An admin screen has the opposite question — "what is
 * anybody holding in this app, and for how long" — and no prefix of the old
 * key could answer it: workspace and table were simply absent, and a global
 * scan over every workspace's locks is both slow and a leak. Ids move into
 * the key so the scan can be scoped and each hit is self-describing. The TTL
 * is 30 seconds, so the layout change needs no migration: a deploy drops
 * whatever claims were in flight, which is what a deploy does to them anyway.
 */
import { Redis } from "ioredis";
import { env } from "../../config";

const TTL_MS = 30_000;

/** Everything a lock is about — the ids that make it findable and linkable. */
export interface LockRef {
  workspaceId: string;
  typeId: string;
  entryId: string;
  fieldId: string;
}

/** One held lock, as the admin listing sees it. */
export interface HeldLock {
  typeId: string;
  entryId: string;
  fieldId: string;
  holderId: string;
  /** Milliseconds remaining before it expires on its own. */
  expiresInMs: number;
}

export interface FieldLockResult {
  holderId: string;
  acquired: boolean;
}

interface FieldLockStore {
  acquire(ref: LockRef, userId: string): Promise<FieldLockResult>;
  release(ref: LockRef, userId: string): Promise<void>;
  /** Force a release regardless of holder (B47). Returns the holder, if any. */
  forceRelease(ref: LockRef): Promise<string | null>;
  forEntry(ref: Omit<LockRef, "fieldId">): Promise<Record<string, string>>;
  inWorkspace(workspaceId: string): Promise<HeldLock[]>;
}

/**
 * `|` separates the ids from each other for the same reason the presence
 * store uses it: no id contains it, so no prefix scan can bleed from one
 * scope into a longer one.
 */
const keyOf = (ref: LockRef) => `${ref.workspaceId}|${ref.typeId}|${ref.entryId}|${ref.fieldId}`;
const entryPrefix = (ref: Omit<LockRef, "fieldId">) =>
  `${ref.workspaceId}|${ref.typeId}|${ref.entryId}|`;

// ---- in-memory store (single node) ----------------------------------------
interface MemoryLock {
  userId: string;
  expiresAt: number;
}
const memoryLocks = new Map<string, MemoryLock>();

function sweep(): void {
  const now = Date.now();
  for (const [key, lock] of memoryLocks) {
    if (lock.expiresAt <= now) memoryLocks.delete(key);
  }
}

const memoryStore: FieldLockStore = {
  async acquire(ref, userId) {
    sweep();
    const key = keyOf(ref);
    const existing = memoryLocks.get(key);
    if (existing && existing.userId !== userId && existing.expiresAt > Date.now()) {
      return { holderId: existing.userId, acquired: false };
    }
    memoryLocks.set(key, { userId, expiresAt: Date.now() + TTL_MS });
    return { holderId: userId, acquired: true };
  },
  async release(ref, userId) {
    const key = keyOf(ref);
    const existing = memoryLocks.get(key);
    if (existing && existing.userId === userId) memoryLocks.delete(key);
  },
  async forceRelease(ref) {
    const key = keyOf(ref);
    const existing = memoryLocks.get(key);
    if (!existing) return null;
    memoryLocks.delete(key);
    return existing.userId;
  },
  async forEntry(ref) {
    sweep();
    const prefix = entryPrefix(ref);
    const out: Record<string, string> = {};
    for (const [key, lock] of memoryLocks) {
      if (key.startsWith(prefix)) out[key.slice(prefix.length)] = lock.userId;
    }
    return out;
  },
  async inWorkspace(workspaceId) {
    sweep();
    const prefix = `${workspaceId}|`;
    const held: HeldLock[] = [];
    for (const [key, lock] of memoryLocks) {
      if (!key.startsWith(prefix)) continue;
      const [, typeId = "", entryId = "", fieldId = ""] = key.split("|");
      held.push({
        typeId,
        entryId,
        fieldId,
        holderId: lock.userId,
        expiresInMs: Math.max(0, lock.expiresAt - Date.now()),
      });
    }
    return held;
  },
};

// ---- Redis store (multi node) ----------------------------------------------
function redisStore(url: string): FieldLockStore {
  const redis = new Redis(url, { lazyConnect: false, maxRetriesPerRequest: 2 });
  redis.on("error", (error) => console.error("[field-locks] redis error:", error.message));
  const key = (ref: LockRef) => `simitless:flock:${keyOf(ref)}`;

  /** Every key under a prefix, with its holder and remaining TTL. */
  async function scan(prefix: string): Promise<{ key: string; holder: string; ttl: number }[]> {
    const found: { key: string; holder: string; ttl: number }[] = [];
    let cursor = "0";
    do {
      const [next, keys] = await redis.scan(cursor, "MATCH", `${prefix}*`, "COUNT", 100);
      cursor = next;
      for (const k of keys) {
        // PTTL alongside the value: the admin screen's "held for how long" is
        // the whole point of the listing, and a lock with no time left is
        // about to vanish rather than something to act on.
        const [holder, ttl] = await Promise.all([redis.get(k), redis.pttl(k)]);
        if (holder) found.push({ key: k, holder, ttl });
      }
    } while (cursor !== "0");
    return found;
  }

  return {
    async acquire(ref, userId) {
      const k = key(ref);
      const set = await redis.set(k, userId, "PX", TTL_MS, "NX");
      if (set === "OK") return { holderId: userId, acquired: true };
      const holder = await redis.get(k);
      if (holder === userId || holder === null) {
        await redis.set(k, userId, "PX", TTL_MS);
        return { holderId: userId, acquired: true };
      }
      return { holderId: holder, acquired: false };
    },
    async release(ref, userId) {
      const k = key(ref);
      const holder = await redis.get(k);
      if (holder === userId) await redis.del(k);
    },
    async forceRelease(ref) {
      const k = key(ref);
      const holder = await redis.get(k);
      if (!holder) return null;
      await redis.del(k);
      return holder;
    },
    async forEntry(ref) {
      const prefix = `simitless:flock:${entryPrefix(ref)}`;
      const out: Record<string, string> = {};
      for (const { key: found, holder } of await scan(prefix)) {
        out[found.slice(prefix.length)] = holder;
      }
      return out;
    },
    async inWorkspace(workspaceId) {
      const prefix = `simitless:flock:${workspaceId}|`;
      return (await scan(prefix)).map(({ key: found, holder, ttl }) => {
        const [typeId = "", entryId = "", fieldId = ""] = found.slice(prefix.length).split("|");
        return { typeId, entryId, fieldId, holderId: holder, expiresInMs: Math.max(0, ttl) };
      });
    },
  };
}

const store: FieldLockStore = env.REDIS_URL ? redisStore(env.REDIS_URL) : memoryStore;

/** Acquire or renew the lock on one field. Fails (acquired:false) if held by another. */
export function acquireFieldLock(ref: LockRef, userId: string): Promise<FieldLockResult> {
  return store.acquire(ref, userId);
}

/** Release the lock — only the holder can. */
export function releaseFieldLock(ref: LockRef, userId: string): Promise<void> {
  return store.release(ref, userId);
}

/**
 * B47 — take a lock away from whoever holds it. The caller is responsible for
 * the capability check AND for telling the holder: a released lock does not
 * stop a save that is already drafted, because locks are advisory.
 */
export function forceReleaseFieldLock(ref: LockRef): Promise<string | null> {
  return store.forceRelease(ref);
}

/** Snapshot of every held field lock for one entry: fieldId → holder userId. */
export function fieldLocksForEntry(ref: Omit<LockRef, "fieldId">): Promise<Record<string, string>> {
  return store.forEntry(ref);
}

/** Every field lock held anywhere in a workspace (B47's admin listing). */
export function fieldLocksInWorkspace(workspaceId: string): Promise<HeldLock[]> {
  return store.inWorkspace(workspaceId);
}
