import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { createField, entryPath, freshApp, oneEntryPath } from "./helpers";

/**
 * What the orphan sweep is told when a record goes away, and why it must not
 * act on it unchecked.
 *
 * A mark says the thing that named an object went away. It does not say the
 * object is unreferenced — one file can have two referents — and this pins the
 * case that makes the difference visible.
 *
 * The deletion itself is not exercised here: it waits out `ORPHAN_GRACE_DAYS`,
 * which is a correctness rule rather than a knob to turn down for a test. The
 * rule that reads this bookkeeping is unit-tested in `orphanObjects.test.ts`.
 */

const CONTROL_DB =
  process.env.CONTROL_DATABASE_URL ??
  "postgres://simitless:simitless@localhost:5433/simitless_control";

/** The storage keys marked for deletion in this workspace. */
async function markedKeys(workspaceId: string): Promise<string[]> {
  const sql = postgres(CONTROL_DB, { onnotice: () => {} });
  try {
    const rows = await sql<{ storage_key: string }[]>`
      SELECT storage_key FROM orphan_objects WHERE workspace_id = ${workspaceId}
    `;
    return rows.map((row) => row.storage_key).sort();
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/**
 * Upload a file the way the browser does, and return its stored URL.
 *
 * Through the app-scoped route, which is what a record's file field uses, so
 * the whole mark-and-sweep path here runs against the foldered key shape
 * (`<ws>/<app>/<type>/<name>-<hex>.png`) rather than a flat one.
 */
async function upload(
  api: import("@playwright/test").APIRequestContext,
  workspaceId: string,
  appId: string,
  typeId: string,
  name: string,
): Promise<string> {
  const res = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/files?typeId=${typeId}`,
    {
      multipart: {
        file: { name, mimeType: "image/png", buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47]) },
      },
    },
  );
  expect(res.ok(), `upload failed: ${res.status()} ${await res.text()}`).toBeTruthy();
  return ((await res.json()) as { url: string }).url;
}

const keyOf = (url: string) => url.replace(/^\/files\//, "");

test("a file two records share is still marked, and the survivor keeps it", async () => {
  // The mark is a *candidate*; `liveFileKeys` is what stops the sweep acting on
  // it while the copy is still displaying the picture. Duplicating a record
  // through the UI copies the file field verbatim, which is how one object ends
  // up with two referents.
  const { api, workspaceId, appId, tableId } = await freshApp();
  const photo = await createField(api, workspaceId, appId, tableId, "image", "Photo");
  const url = await upload(api, workspaceId, appId, tableId, "shared.png");
  // The key is a tree, and its leaf is a name a person could read.
  expect(url).toMatch(
    new RegExp(`^/files/${workspaceId}/${appId}/${tableId}/shared-[0-9a-f]{8}\\.png$`),
  );
  const value = { url, name: "shared.png", size: 4, mime: "image/png" };

  const first = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [photo.id]: value } },
  });
  const copy = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [photo.id]: value } },
  });
  expect(first.ok(), await first.text()).toBeTruthy();
  expect(copy.ok(), await copy.text()).toBeTruthy();
  const firstId = ((await first.json()) as { id: string }).id;
  const copyId = ((await copy.json()) as { id: string }).id;

  const removed = await api.delete(oneEntryPath(workspaceId, appId, tableId, firstId));
  expect(removed.ok(), await removed.text()).toBeTruthy();
  await expect.poll(() => markedKeys(workspaceId), { timeout: 10_000 }).toEqual([keyOf(url)]);

  // And the survivor still names it — which is exactly what the sweep's
  // reference check reads, and why the mark alone must not be acted on.
  const survivor = await api.get(oneEntryPath(workspaceId, appId, tableId, copyId));
  expect(survivor.ok()).toBeTruthy();
  expect(JSON.stringify(await survivor.json())).toContain(url);
});
