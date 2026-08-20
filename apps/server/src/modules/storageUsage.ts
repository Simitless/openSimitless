import { controlSchema } from "@simitless/core";
import { eq, sql } from "drizzle-orm";
import { env } from "../config";
import { limitFor } from "./entitlements";
import { controlDb } from "../db/control";

const { workspaces, workspaceStorage } = controlSchema;

/**
 * What a workspace is using of the object store, and whether it may use more.
 *
 * Until this, `MAX_STORAGE_MB_PER_WORKSPACE` was enforced by walking the
 * uploads directory on every upload — so it applied on local disk and nowhere
 * else. A hosted deployment on S3 had no quota and, worse, no measurement: the
 * only record of how much of the bucket a workspace occupied was the bucket.
 *
 * The counter here is deliberately two-natured. Uploads and deletes adjust it
 * by their own size, which is one indexed write and always available before
 * the bytes are accepted. The nightly audit lists the store and *sets* it,
 * which is the authoritative figure and the thing that repairs the drift the
 * increments accumulate — a failed upload counted before it failed, an object
 * removed by a lifecycle rule we never saw, a workspace that existed before
 * any of this shipped.
 *
 * Neither half is redundant: the increment makes the quota enforceable in the
 * moment, and the measurement makes it true.
 */

export const BYTES_PER_MB = 1024 * 1024;

export interface StorageUsage {
  bytes: number;
  objects: number;
  /** When a listing last established these figures; null = never measured. */
  measuredAt: Date | null;
}

/** MB to one decimal, so a workspace using 400 KB does not read as `0`. */
function inMb(bytes: number): string {
  const mb = bytes / BYTES_PER_MB;
  return mb >= 10 ? String(Math.round(mb)) : String(Math.round(mb * 10) / 10);
}

/**
 * Whether `adding` more bytes would put a workspace over its quota, and what
 * to tell the person if it would.
 *
 * Pure, and separated from the reads around it, because this is the part with
 * an off-by-one in it: the check is on the total *after* the write, a quota of
 * 0 means unlimited rather than "nothing allowed", and a figure that has drifted
 * low is the failure direction to prefer — refusing a paying customer's upload
 * over an accounting error is worse than letting a workspace run slightly over
 * until the nightly audit corrects the count.
 */
export function storageQuotaMessage(
  usedBytes: number,
  adding: number,
  quotaMb: number,
): string | null {
  if (quotaMb <= 0) return null;
  if (usedBytes + adding <= quotaMb * BYTES_PER_MB) return null;
  return `workspace storage quota reached (${inMb(usedBytes)}/${quotaMb} MB)`;
}

/** The counter as it stands. Zeroes for a workspace that has never uploaded. */
export async function usageOf(workspaceId: string): Promise<StorageUsage> {
  const [row] = await controlDb
    .select({
      bytes: workspaceStorage.bytes,
      objects: workspaceStorage.objects,
      measuredAt: workspaceStorage.measuredAt,
    })
    .from(workspaceStorage)
    .where(eq(workspaceStorage.workspaceId, workspaceId))
    .limit(1);
  return row ?? { bytes: 0, objects: 0, measuredAt: null };
}

/**
 * Adjust the counter by one object's worth. Negative to subtract.
 *
 * Never throws: an upload that succeeded must not be reported as failed
 * because the bookkeeping for it did not land, which is the same rule
 * `logAction` and `markOrphans` follow. A lost increment is corrected by the
 * next audit; a 500 after the bytes are stored is not corrected by anything.
 */
export async function addUsage(workspaceId: string, bytes: number, objects = 1): Promise<void> {
  if (bytes === 0 && objects === 0) return;
  await controlDb
    .insert(workspaceStorage)
    .values({
      workspaceId,
      // A first sighting that is a *decrement* means the counter never saw the
      // upload it is undoing; the row starts at zero rather than negative.
      bytes: Math.max(0, bytes),
      objects: Math.max(0, objects),
    })
    .onConflictDoUpdate({
      target: workspaceStorage.workspaceId,
      set: {
        // GREATEST(…, 0): the running total is approximate between audits, and
        // a decrement that outruns it must not leave a negative quota — which
        // would read as free space nobody has.
        bytes: sql`GREATEST(${workspaceStorage.bytes} + ${bytes}, 0)`,
        objects: sql`GREATEST(${workspaceStorage.objects} + ${objects}, 0)`,
        updatedAt: new Date(),
      },
    })
    .catch((error) => console.error("[storage] usage update failed:", error));
}

/** Record a figure a listing established. Stamps `measuredAt`. */
export async function setUsage(workspaceId: string, bytes: number, objects: number): Promise<void> {
  const now = new Date();
  await controlDb
    .insert(workspaceStorage)
    .values({ workspaceId, bytes, objects, measuredAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: workspaceStorage.workspaceId,
      set: { bytes, objects, measuredAt: now, updatedAt: now },
    })
    .catch((error) => console.error("[storage] usage measurement failed:", error));
}

/**
 * Forget a workspace entirely — called once its objects are actually gone.
 *
 * Not on purge: a purged workspace's files outlive its rows by the orphan
 * grace period, and zeroing the counter the moment the workspace disappears
 * would report bytes that are still there, still listed, and still billed as
 * nobody's.
 */
export async function clearUsage(workspaceId: string): Promise<void> {
  await controlDb
    .delete(workspaceStorage)
    .where(eq(workspaceStorage.workspaceId, workspaceId))
    .catch((error) => console.error("[storage] usage clear failed:", error));
}

/**
 * The quota in force: the per-workspace override, else the plan's, else the
 * deployment's. See `entitlements.ts` for the order and why.
 */
export async function storageQuotaMbFor(workspaceId: string): Promise<number> {
  const [row] = await controlDb
    .select({ settings: workspaces.settings })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);
  const raw = (row?.settings as { quotaStorageMb?: unknown } | null)?.quotaStorageMb;
  const override = typeof raw === "number" && raw >= 0 ? raw : undefined;
  return limitFor(workspaceId, "storageMb", override, env.MAX_STORAGE_MB_PER_WORKSPACE);
}

/**
 * The guard the upload paths call: an error string, or null when allowed.
 *
 * The quota is read first so an unlimited deployment — every self-host, by
 * default — costs one indexed read rather than two.
 */
export async function storageQuotaError(
  workspaceId: string,
  adding: number,
): Promise<string | null> {
  const quotaMb = await storageQuotaMbFor(workspaceId);
  if (quotaMb <= 0) return null;
  const { bytes } = await usageOf(workspaceId);
  return storageQuotaMessage(bytes, adding, quotaMb);
}
