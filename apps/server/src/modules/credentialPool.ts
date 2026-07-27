import { and, eq } from "drizzle-orm";
import { dataSchema } from "@simitless/core";
import type { DataDb } from "../db/routing";
import { decryptSecret } from "./credentials";
import { rateLimit } from "./rateLimit";

const { credentials } = dataSchema;

/**
 * Key pool with rate limits — how enrichment draws credentials.
 *
 * A credential may hold several keys for the same service and an allowance
 * (`max` uses per key per `windowSeconds`). One outbound request = one
 * acquisition = one slot on exactly one key:
 *
 *  - **spill** (default): always try key 1 first, overflow to key 2, then 3 —
 *    key 1 carries the steady load and the others absorb bursts;
 *  - **roundrobin**: start from a window-rotated key so load spreads evenly —
 *    for services that watch per-key usage patterns rather than just rates.
 *
 * When every key's window is full, the request WAITS its turn (bounded, see
 * MAX_WAIT_MS) instead of failing — this is the queue that stops a 200-row
 * import from turning into 150 rate-limit errors. Waiters go through a
 * per-credential FIFO, so ordering is fair and retries do not stampede.
 *
 * Counting reuses modules/rateLimit.ts: with REDIS_URL the windows are shared
 * across API instances (real limits behind a load balancer); without it they
 * are per-process, which overshoots by at most a factor of the instance count
 * — stated here because it is the same honest caveat rateLimit itself makes.
 */

export interface CredentialRateLimit {
  /** Uses allowed per key per window. */
  max: number;
  windowSeconds: number;
  strategy?: "spill" | "roundrobin";
}

/** Give up waiting after this long; the caller stores a retryable cell error. */
const MAX_WAIT_MS = 30_000;

export function asCredentialRateLimit(value: unknown): CredentialRateLimit | null {
  const candidate = (value ?? null) as Record<string, unknown> | null;
  if (!candidate || typeof candidate !== "object") return null;
  const max = Number(candidate.max);
  const windowSeconds = Number(candidate.windowSeconds);
  if (!Number.isInteger(max) || max < 1 || max > 100_000) return null;
  if (!Number.isInteger(windowSeconds) || windowSeconds < 1 || windowSeconds > 86_400) return null;
  return {
    max,
    windowSeconds,
    strategy: candidate.strategy === "roundrobin" ? "roundrobin" : "spill",
  };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Per-credential FIFO so waiters keep their order instead of stampeding. */
const queues = new Map<string, Promise<unknown>>();
function enqueue<T>(key: string, task: () => Promise<T>): Promise<T> {
  const tail = queues.get(key) ?? Promise.resolve();
  const run = tail.then(task, task);
  // Keep the chain from growing forever once it settles.
  queues.set(
    key,
    run.then(
      () => undefined,
      () => undefined,
    ),
  );
  return run;
}

/**
 * Pick a key with capacity, honouring the strategy; null when every key's
 * window is currently full.
 */
async function tryAcquire(
  poolKey: string,
  keys: string[],
  limit: CredentialRateLimit,
): Promise<string | null> {
  const windowMs = limit.windowSeconds * 1000;
  // Round-robin rotates the STARTING key per window; spill always starts at 0.
  const start =
    limit.strategy === "roundrobin" ? Math.floor(Date.now() / windowMs) % keys.length : 0;
  for (let offset = 0; offset < keys.length; offset++) {
    const index = (start + offset) % keys.length;
    const result = await rateLimit(`${poolKey}:${index}`, windowMs, limit.max);
    if (!result.limited) return keys[index]!;
  }
  return null;
}

/**
 * One decrypted key for `name`, charged against the pool's allowance. Waits
 * (bounded) when saturated. Throws — naming the credential, never a secret —
 * when the credential is unknown or the wait cap is exceeded.
 */
export async function acquireCredentialKey(
  db: DataDb,
  workspaceId: string,
  name: string,
): Promise<string> {
  const [row] = await db
    .select({
      ciphertext: credentials.ciphertext,
      extraCiphertexts: credentials.extraCiphertexts,
      rateLimit: credentials.rateLimit,
    })
    .from(credentials)
    .where(and(eq(credentials.workspaceId, workspaceId), eq(credentials.name, name)))
    .limit(1);
  if (!row) throw new Error(`unknown credential "${name}"`);

  const extras = (Array.isArray(row.extraCiphertexts) ? row.extraCiphertexts : []) as {
    ciphertext?: string;
  }[];
  const keys = [
    row.ciphertext,
    ...extras.map((extra) => extra.ciphertext).filter((c): c is string => typeof c === "string"),
  ];
  const limit = asCredentialRateLimit(row.rateLimit);
  if (limit === null) return decryptSecret(keys[0]!);

  const poolKey = `cred:${workspaceId}:${name}`;
  return enqueue(poolKey, async () => {
    const deadline = Date.now() + MAX_WAIT_MS;
    // Poll at roughly the pool's own drain pace, bounded to stay responsive.
    const interval = Math.min(
      2000,
      Math.max(100, Math.floor((limit.windowSeconds * 1000) / (limit.max * keys.length))),
    );
    for (;;) {
      const key = await tryAcquire(poolKey, keys, limit);
      if (key !== null) return decryptSecret(key);
      if (Date.now() >= deadline) {
        throw new Error(
          `credential "${name}" is rate-limited (all ${keys.length} key(s) exhausted) — will retry on the next write or recalculation`,
        );
      }
      await sleep(interval);
    }
  });
}

/**
 * Resolve a SET of credential names, one acquisition each — the unit the
 * enrichment fetch uses, so a name appearing in both the URL and a header
 * costs exactly one slot.
 */
export async function acquireSecrets(
  db: DataDb,
  workspaceId: string,
  names: Iterable<string>,
): Promise<Map<string, string>> {
  const resolved = new Map<string, string>();
  for (const name of new Set(names)) {
    resolved.set(name, await acquireCredentialKey(db, workspaceId, name));
  }
  return resolved;
}
