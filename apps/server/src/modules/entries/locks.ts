/**
 * Soft edit locks (legacy editlocks): advisory, TTL-based, in-memory.
 * Single-node scope — a Redis-backed store is the multi-node follow-up
 * (noted in MIGRATION.md). Locks expire on their own; releasing is a
 * courtesy, not a requirement.
 */
const TTL_MS = 30_000;

interface Lock {
  userId: string;
  expiresAt: number;
}

const locks = new Map<string, Lock>();

function sweep(): void {
  const now = Date.now();
  for (const [entryId, lock] of locks) {
    if (lock.expiresAt <= now) locks.delete(entryId);
  }
}

/** Acquire or renew. Returns the holder — callers compare with their own id. */
export function acquireLock(entryId: string, userId: string): { holderId: string; acquired: boolean } {
  sweep();
  const existing = locks.get(entryId);
  if (existing && existing.userId !== userId && existing.expiresAt > Date.now()) {
    return { holderId: existing.userId, acquired: false };
  }
  locks.set(entryId, { userId, expiresAt: Date.now() + TTL_MS });
  return { holderId: userId, acquired: true };
}

export function releaseLock(entryId: string, userId: string): void {
  const existing = locks.get(entryId);
  if (existing && existing.userId === userId) locks.delete(entryId);
}

export function lockHolder(entryId: string): string | null {
  sweep();
  return locks.get(entryId)?.userId ?? null;
}
