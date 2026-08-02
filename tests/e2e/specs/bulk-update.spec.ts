import { expect, test } from "@playwright/test";
import { createField, dataOf, entryPath, freshApp } from "./helpers";

/**
 * `POST .../entries/bulk-update` had no e2e coverage at all — including of a
 * real gap: unlike every other entry-write path (create, update, restore,
 * import, public create links, portal writes, inbound webhooks), it called
 * `validateEntryData` but never `enforceUniqueInTx`, so a bulk edit could
 * silently write a duplicate value into a `unique` field.
 */
function bulkUpdatePath(workspaceId: string, appId: string): string {
  return `${entryPath(workspaceId, appId)}/bulk-update`;
}

test("bulk-updating a shared value across several records succeeds", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const status = await createField(api, workspaceId, appId, tableId, "text", "Status");
  const path = entryPath(workspaceId, appId);

  const ids = await Promise.all(
    [0, 1].map(async () => {
      const res = await api.post(path, { data: { typeId: tableId, data: {} } });
      return ((await res.json()) as { id: string }).id;
    }),
  );

  const bulk = await api.post(bulkUpdatePath(workspaceId, appId), {
    data: { typeId: tableId, ids, data: { [status.id]: "reviewed" } },
  });
  expect(bulk.ok(), await bulk.text()).toBeTruthy();
  const result = (await bulk.json()) as { updated: number; failed: number };
  expect(result).toMatchObject({ updated: 2, failed: 0 });

  const list = await api.get(`${path}?typeId=${tableId}`);
  const rows = (await list.json()) as { id: string; data: Record<string, unknown> }[];
  for (const row of rows) expect(dataOf(row)[status.id]).toBe("reviewed");
});

test("bulk-updating into a unique field is rejected exactly like any other write", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const sku = await createField(api, workspaceId, appId, tableId, "text", "SKU", {
    unique: true,
  });
  const path = entryPath(workspaceId, appId);

  const existing = await api.post(path, {
    data: { typeId: tableId, data: { [sku.id]: "TAKEN" } },
  });
  expect(existing.ok()).toBeTruthy();
  const target = await api.post(path, { data: { typeId: tableId, data: {} } });
  const targetId = ((await target.json()) as { id: string }).id;

  // Setting the target row to a value another row already holds.
  const clash = await api.post(bulkUpdatePath(workspaceId, appId), {
    data: { typeId: tableId, ids: [targetId], data: { [sku.id]: "TAKEN" } },
  });
  expect(clash.ok(), await clash.text()).toBeTruthy();
  const clashResult = (await clash.json()) as {
    updated: number;
    failed: number;
    errors: { id: string; messages: string[] }[];
  };
  expect(clashResult).toMatchObject({ updated: 0, failed: 1 });
  expect(clashResult.errors[0]?.messages[0]).toContain("must be unique");

  // The rejected row's value is untouched.
  const after = await api.get(`${path}/${targetId}?typeId=${tableId}`);
  expect(dataOf((await after.json()) as { data: Record<string, unknown> })[sku.id]).toBeFalsy();

  // Bulk-applying the SAME new value to two rows in one call collides with
  // each other, not just with pre-existing data — only the first can win.
  const other = await api.post(path, { data: { typeId: tableId, data: {} } });
  const otherId = ((await other.json()) as { id: string }).id;
  const withinBatch = await api.post(bulkUpdatePath(workspaceId, appId), {
    data: { typeId: tableId, ids: [targetId, otherId], data: { [sku.id]: "FRESH" } },
  });
  const withinBatchResult = (await withinBatch.json()) as { updated: number; failed: number };
  expect(withinBatchResult).toMatchObject({ updated: 1, failed: 1 });
});
