import { controlSchema } from "@simitless/core";
import { env } from "../config";
import { controlDb } from "../db/control";
import { liveFileKeys } from "./liveFileUrls";
import { markOrphanKeys } from "./orphanObjects";
import { type ListedObject, storage } from "./storage";
import { storageKeyPartsOf } from "./storageKeys";
import { setUsage } from "./storageUsage";

/**
 * The nightly reconciliation between what the object store holds and what the
 * platform thinks it holds.
 *
 * Three holes it closes, all of them the same shape — objects in the bucket
 * that nothing is accounting for:
 *
 *  1. **No measurement on S3.** The quota was a directory walk, so a hosted
 *     deployment had no idea how much any workspace was storing.
 *  2. **Abandoned uploads.** A file attached to a form that is then never
 *     saved is referenced by nothing and marked by nothing — no record was
 *     deleted, so the orphan sweep is never told about it. It is stored, and
 *     paid for, forever. This is the common case, not the rare one: it is what
 *     "changed my mind about that attachment" does.
 *  3. **Incomplete multipart uploads.** Their parts are billed and do not
 *     appear in a listing at all, so nothing above can even see them.
 *
 * ## Why this only ever *marks*
 *
 * Nothing here deletes. An object it judges unreferenced becomes an
 * `orphan_objects` candidate, which the existing sweep re-checks against a
 * freshly-read live set and only then removes, after its own grace period. So
 * an abandoned upload is deleted about two grace periods after it was made,
 * having been found unreferenced twice, by two different passes, at two
 * different times. That is the right amount of paranoia for an irreversible
 * operation performed by a cron job on a customer's data.
 */

/**
 * How many objects one workspace's listing will walk before giving up.
 *
 * A bound rather than a budget: past it the usage figure is a lower bound and
 * is recorded as one (`measuredAt` stays where it was), because a number
 * presented as measured had better have been.
 */
export const AUDIT_SCAN_CAP = 1_000_000;

/**
 * Whether an object is one this audit is allowed to have an opinion about.
 *
 * Only `<ws>/<app>/<type>/<file>` — a file stored against a *table* — and that
 * restriction is the whole safety argument, not a convenience.
 *
 * `liveFileKeys` establishes what is referenced by scanning entry data, which
 * is complete for exactly one class of object: the ones a record's file field
 * uploaded, which the client always sends through the app+`typeId` route. It
 * is *not* complete for the rest. An app icon lives in `applications.config`,
 * a workspace icon in `workspaces.settings`, and neither is an entry — so an
 * audit that judged them by the live set would mark every branding image on
 * the platform and delete it a fortnight later.
 *
 * The folder shape is what makes this checkable at all: the scope of an object
 * is in its key, so "is this a record's file" is a property of the path rather
 * than a database question. It is the first thing the tree has bought that a
 * flat key could not have.
 */
export function auditable(key: string): boolean {
  return storageKeyPartsOf(`/files/${key}`)?.scope.length === 2;
}

/**
 * What to do with one listed object.
 *
 * Three refusals before a mark, and each is a different way of being wrong:
 *
 *  - not a table's file → out of scope, see {@link auditable};
 *  - written recently → it may be a direct upload whose record has not been
 *    saved yet. The bytes reach the bucket before the form is submitted, which
 *    is the point of direct upload and also means "unreferenced" is the normal
 *    state of a perfectly good upload for as long as the person is still
 *    filling in the form;
 *  - the live set is missing or partial → the same rule `orphanVerdict`
 *    follows, for the same reason: an incomplete answer looks exactly like
 *    "nothing references this".
 */
export function auditVerdict(
  object: ListedObject,
  live: { keys: Set<string>; complete: boolean } | null,
  cutoff: Date,
): "mark" | "keep" {
  if (!auditable(object.key)) return "keep";
  if (object.lastModified.getTime() >= cutoff.getTime()) return "keep";
  if (!live || !live.complete) return "keep";
  return live.keys.has(object.key) ? "keep" : "mark";
}

export interface WorkspaceAudit {
  bytes: number;
  objects: number;
  /** Objects newly marked as orphan candidates by this pass. */
  marked: number;
  /** Incomplete multipart uploads aborted by this pass. */
  aborted: number;
  /** False when the listing hit {@link AUDIT_SCAN_CAP}. */
  complete: boolean;
}

/**
 * Measure one workspace, and mark what nothing points at.
 *
 * The measurement happens whatever the live set says — it is a property of the
 * store, and a workspace whose database is unreachable still occupies bytes
 * somebody is paying for. Only the marking needs the references.
 */
export async function auditWorkspaceStorage(
  workspaceId: string,
  now = new Date(),
): Promise<WorkspaceAudit> {
  const cutoff = new Date(now.getTime() - env.ORPHAN_GRACE_DAYS * 24 * 60 * 60 * 1000);
  const live = await liveFileKeys(workspaceId);

  let bytes = 0;
  let objects = 0;
  let complete = true;
  const candidates: string[] = [];
  for await (const object of storage.list(`${workspaceId}/`)) {
    if (objects >= AUDIT_SCAN_CAP) {
      complete = false;
      break;
    }
    bytes += object.size;
    objects += 1;
    if (auditVerdict(object, live, cutoff) === "mark") candidates.push(object.key);
  }

  // A capped listing is a lower bound, so it updates the figure without
  // claiming to have measured it — `measuredAt` is the column that says
  // "this was checked against the store", and a partial walk did not.
  if (complete) await setUsage(workspaceId, bytes, objects);

  const marked = candidates.length > 0 ? await markOrphanKeys(workspaceId, candidates) : 0;
  const aborted = await reapIncompleteUploads(`${workspaceId}/`, now);
  return { bytes, objects, marked, aborted, complete };
}

/**
 * Abort multipart uploads under a prefix that were begun long enough ago that
 * nobody is still uploading them.
 *
 * The age test is the whole of it: a live upload of a 40 GB asset over a poor
 * connection is a legitimately old, legitimately incomplete upload, and
 * cancelling it because a cron job ran would destroy hours of a customer's
 * transfer. `INCOMPLETE_UPLOAD_DAYS` is therefore days rather than hours.
 *
 * This complements the bucket's own `AbortIncompleteMultipartUpload` lifecycle
 * rule rather than replacing it — that rule is the one that still works when
 * this server is not running, and it is what docs/OPERATIONS.md asks operators
 * to set. Doing it here too means a deployment on a store without lifecycle
 * rules (or an operator who did not set one) is not silently accumulating
 * charges nobody can see.
 */
export async function reapIncompleteUploads(prefix: string, now = new Date()): Promise<number> {
  if (!storage.direct) return 0;
  const cutoff = new Date(now.getTime() - env.INCOMPLETE_UPLOAD_DAYS * 24 * 60 * 60 * 1000);
  let aborted = 0;
  let pending: Awaited<ReturnType<NonNullable<typeof storage.direct>["listMultipart"]>>;
  try {
    pending = await storage.direct.listMultipart(prefix);
  } catch (error) {
    console.error("[storage] listing incomplete uploads failed:", error);
    return 0;
  }
  for (const upload of pending) {
    if (upload.initiated.getTime() >= cutoff.getTime()) continue;
    try {
      await storage.direct.abortMultipart(upload.key, upload.uploadId);
      aborted += 1;
    } catch (error) {
      // One unabortable upload must not stop the rest; it will be offered
      // again tomorrow, and the lifecycle rule is the backstop.
      console.error(`[storage] aborting ${upload.key} failed:`, error);
    }
  }
  return aborted;
}

export interface StorageAudit {
  workspaces: number;
  bytes: number;
  objects: number;
  marked: number;
  aborted: number;
  /** Workspaces whose listing failed outright. */
  failed: number;
}

/**
 * Audit every workspace, one at a time.
 *
 * Sequential deliberately. This is a background pass with no deadline, and the
 * only thing concurrency would buy is a burst of LIST requests against the
 * store — which costs money on S3, is rate-limited on most of the rest, and
 * would make the sweep's failure mode "everything at once" rather than "one
 * workspace".
 *
 * Workspace ids come straight from the control plane rather than through
 * `forEachWorkspace`: a listing needs no data-plane connection, and opening
 * one per workspace to not use it would be the expensive half of the loop.
 */
export async function runStorageAudit(now = new Date()): Promise<StorageAudit> {
  const rows = await controlDb
    .select({ id: controlSchema.workspaces.id })
    .from(controlSchema.workspaces);
  const total: StorageAudit = {
    workspaces: 0,
    bytes: 0,
    objects: 0,
    marked: 0,
    aborted: 0,
    failed: 0,
  };
  for (const row of rows) {
    try {
      const one = await auditWorkspaceStorage(row.id, now);
      total.workspaces += 1;
      total.bytes += one.bytes;
      total.objects += one.objects;
      total.marked += one.marked;
      total.aborted += one.aborted;
    } catch (error) {
      total.failed += 1;
      console.error(`[storage] audit of ${row.id} failed:`, error);
    }
  }
  return total;
}
