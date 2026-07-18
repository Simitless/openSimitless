/**
 * Field-level edit locks (legacy tools/fieldLocker + editLocks): ephemeral,
 * per (entry × field) presence — a user focusing a field holds it so peers see
 * "🔒 Name" and can't edit it concurrently. Distinct from the whole-entry soft
 * lock (locks.ts). In-memory + TTL, matching the realtime bus's single-node
 * model; multi-node would need Redis pub/sub like the bus itself. Advisory:
 * the actual write is still ACL- and validation-enforced.
 */
const TTL_MS = 30_000;

interface FieldLock {
  userId: string;
  expiresAt: number;
}

const locks = new Map<string, FieldLock>(); // key: `${entryId}:${fieldId}`

const keyOf = (entryId: string, fieldId: string) => `${entryId}:${fieldId}`;

function sweep(): void {
  const now = Date.now();
  for (const [key, lock] of locks) {
    if (lock.expiresAt <= now) locks.delete(key);
  }
}

export interface FieldLockResult {
  holderId: string;
  acquired: boolean;
}

/** Acquire or renew the lock on one field. Fails (acquired:false) if held by another. */
export function acquireFieldLock(
  entryId: string,
  fieldId: string,
  userId: string,
): FieldLockResult {
  sweep();
  const key = keyOf(entryId, fieldId);
  const existing = locks.get(key);
  if (existing && existing.userId !== userId && existing.expiresAt > Date.now()) {
    return { holderId: existing.userId, acquired: false };
  }
  locks.set(key, { userId, expiresAt: Date.now() + TTL_MS });
  return { holderId: userId, acquired: true };
}

/** Release the lock — only the holder can. */
export function releaseFieldLock(entryId: string, fieldId: string, userId: string): void {
  const key = keyOf(entryId, fieldId);
  const existing = locks.get(key);
  if (existing && existing.userId === userId) locks.delete(key);
}

/** Snapshot of every held field lock for one entry: fieldId → holder userId. */
export function fieldLocksForEntry(entryId: string): Record<string, string> {
  sweep();
  const prefix = `${entryId}:`;
  const out: Record<string, string> = {};
  for (const [key, lock] of locks) {
    if (key.startsWith(prefix)) out[key.slice(prefix.length)] = lock.userId;
  }
  return out;
}
