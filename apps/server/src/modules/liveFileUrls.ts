import { dataSchema, ENTRY_HOLDING_KINDS } from "@simitless/core";
import { and, eq, inArray } from "drizzle-orm";
import { dataDbForWorkspace } from "../db/routing";
import { entryTableFor } from "./entries/entryTable";
import { fileUrlsIn, storageKeyOf } from "./storageKeys";

const { types } = dataSchema;

/**
 * Which uploaded objects a workspace still points at.
 *
 * The orphan sweep marks an object when the *thing that named it* goes away —
 * a record deleted, a field converted, an app purged. That is a good signal and
 * it is not a proof, because one object can be named twice. Duplicating a
 * record copies its file field verbatim (`EntryDetail.duplicate`, legacy
 * `noCopyFoot`), so both records carry the same url; deleting the original then
 * marks an object the copy is still displaying, and seven days later the copy's
 * picture is gone. An import or an API client that echoes a url back does the
 * same thing.
 *
 * So the mark is a *candidate* and this is the check. It also removes the reason
 * `fileUrlsIn` has to be conservative about what counts as a file url: anything
 * it finds that is genuinely still in use is spared rather than deleted, so the
 * walker can be widened later (the day a picture can be embedded in prose)
 * without that widening being dangerous.
 *
 * ## Bounded, and what happens at the bound
 *
 * This is a scan, for the same reason the issue report is (`entries/issues.ts`):
 * a url can be anywhere in a JSONB value, so no index answers it. It runs in a
 * background sweep with no deadline, once per workspace that has marks — not
 * per object and not per request.
 *
 * Past {@link LIVE_SCAN_CAP} rows the answer is *incomplete*, and an incomplete
 * live set is the one failure that matters: a url the scan did not reach looks
 * unreferenced and the object gets deleted out from under a live record. So the
 * cap reports itself, and the caller keeps the mark instead of acting on a
 * partial answer. Leaking an object is recoverable; deleting one is not.
 */
export const LIVE_SCAN_CAP = 200_000;

export interface LiveUrls {
  /** Storage keys (not urls) currently referenced somewhere in the workspace. */
  keys: Set<string>;
  /** False when the cap was hit, which makes `keys` a lower bound. */
  complete: boolean;
}

/**
 * Every storage key still referenced by a workspace's records.
 *
 * `null` when the workspace's data cannot be read at all. That is deliberately
 * distinct from "nothing references anything": a workspace whose schema is gone
 * has no references, while a database that is briefly unreachable has an
 * unknown number, and the two must not be treated alike.
 */
export async function liveFileKeys(workspaceId: string): Promise<LiveUrls | null> {
  let db: Awaited<ReturnType<typeof dataDbForWorkspace>>["db"];
  let tableIds: string[];
  try {
    ({ db } = await dataDbForWorkspace(workspaceId));
    const rows = await db
      .select({ id: types.id })
      .from(types)
      .where(
        and(eq(types.workspaceId, workspaceId), inArray(types.kind, [...ENTRY_HOLDING_KINDS])),
      );
    tableIds = rows.map((row) => row.id);
  } catch {
    // Unreachable, or the schema is gone with the workspace. Either way this
    // pass has no opinion; the caller keeps the marks.
    return null;
  }

  const keys = new Set<string>();
  let scanned = 0;
  for (const typeId of tableIds) {
    const table = entryTableFor(typeId);
    let rows: { data: unknown }[];
    try {
      rows = await db
        .select({ data: table.data })
        .from(table)
        .limit(LIVE_SCAN_CAP - scanned + 1);
    } catch {
      // A table listed in `types` whose relation is missing (mid-migration,
      // or a type created but not yet materialised) contributes nothing and
      // must not abort the sweep for the rest of the workspace.
      continue;
    }
    if (scanned + rows.length > LIVE_SCAN_CAP) return { keys, complete: false };
    scanned += rows.length;
    for (const row of rows)
      for (const url of fileUrlsIn(row.data)) {
        const key = storageKeyOf(url);
        if (key) keys.add(key);
      }
  }
  return { keys, complete: true };
}
