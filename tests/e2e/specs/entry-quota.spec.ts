import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { createField, createTable, entryPath, freshApp } from "./helpers";

/**
 * The per-workspace entry quota, and the sweep that counts against it.
 *
 * `entryQuotaError` returns immediately when the quota is 0, and
 * `MAX_ENTRIES_PER_WORKSPACE` defaults to 0 — so the counting half has never
 * run in CI. That half is the part worth covering: since M61 there is no shared
 * `entries` table to count, so `countEntriesOfTypes` has to sum across **every
 * table in the workspace**, and a sweep that missed a table would simply let
 * the workspace past its quota. Nothing would error.
 *
 * The quota is set as the per-workspace override rather than through the
 * environment, so this spec cannot change the limit any other spec runs under.
 * This spec's accounts are not platform admins — `ADMIN_EMAILS` names one
 * fixed address and `signUp` uses random ones (see `ai-budgets.spec.ts`, which
 * asserts the admin API refuses) — so the override goes into the control
 * database directly, the same approach `portal.spec.ts` takes to a flag it
 * cannot reach through the API.
 */

const CONTROL_DB =
  process.env.CONTROL_DATABASE_URL ??
  "postgres://simitless:simitless@localhost:5433/simitless_control";

/**
 * Set the workspace's quota override.
 *
 * Must happen before the workspace's first entry write. `quotaFor` caches the
 * override for 30 seconds, and the cache is filled on first read — which is the
 * first call to `entryQuotaError`, i.e. the first entry create. A brand-new
 * workspace has no cache entry yet, so writing the override now is picked up
 * without waiting the TTL out.
 */
async function setEntryQuota(workspaceId: string, quotaEntries: number): Promise<void> {
  const sql = postgres(CONTROL_DB, { onnotice: () => {} });
  try {
    await sql`
      UPDATE workspaces
         SET settings = coalesce(settings, '{}'::jsonb) || ${sql.json({ quotaEntries })}
       WHERE id = ${workspaceId}`;
  } finally {
    await sql.end();
  }
}

test("the entry quota counts every table in the workspace, and refuses at the limit", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const QUOTA = 6;
  await setEntryQuota(workspaceId, QUOTA);

  // Two tables, because one is the case that cannot tell a working sweep from
  // a broken one: summing a single table looks identical to summing all of
  // them until a second table exists.
  const second = await createTable(api, workspaceId, appId, "Second");
  const nameOf = new Map<string, string>();
  for (const type of [tableId, second.id]) {
    const field = await createField(api, workspaceId, appId, type, "text", "Name");
    nameOf.set(type, field.id);
  }

  // Records are keyed by field id, not by field name.
  const create = (typeId: string, value: string) =>
    api.post(entryPath(workspaceId, appId), {
      data: { typeId, data: { [nameOf.get(typeId) as string]: value } },
    });

  // Three rows in each table: six in total, exactly the quota.
  for (let index = 0; index < 3; index++) {
    const first = await create(tableId, `A${index}`);
    expect(first.status(), `row ${index} of the first table`).toBe(201);
    const other = await create(second.id, `B${index}`);
    expect(other.status(), `row ${index} of the second table`).toBe(201);
  }

  // The seventh is refused — and the message carries the total the sweep
  // arrived at. `6/6` is the assertion that matters: a sweep that counted only
  // the table being written to would have said `3/6` and allowed this row.
  const overflow = await create(tableId, "one too many");
  expect(overflow.status()).toBe(403);
  const { error } = (await overflow.json()) as { error: string };
  expect(error).toContain(`(${QUOTA}/${QUOTA})`);

  // Bulk import is guarded by the same count, charged for the whole batch
  // rather than a row at a time.
  // The import body is CSV-shaped: a column-to-field mapping and rows of cells.
  const bulk = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/import`, {
    data: {
      typeId: tableId,
      columns: [nameOf.get(tableId) as string],
      rows: [["x"], ["y"]],
    },
  });
  expect(bulk.status()).toBe(403);
  expect(((await bulk.json()) as { error: string }).error).toContain(`(${QUOTA}/${QUOTA})`);

  // The rows that were within the quota are all still there — a refusal must
  // not have cost the workspace anything it had already written.
  const listed = await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}&limit=200`);
  expect(((await listed.json()) as unknown[]).length).toBe(3);
});

test("deleting a record frees quota again", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  await setEntryQuota(workspaceId, 2);
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");

  const create = (value: string) =>
    api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [name.id]: value } },
    });

  const first = await create("keep");
  expect(first.status()).toBe(201);
  const second = await create("remove");
  expect(second.status()).toBe(201);
  const { id: removable } = (await second.json()) as { id: string };

  expect((await create("refused")).status()).toBe(403);

  const deleted = await api.delete(
    `${entryPath(workspaceId, appId)}/${removable}?typeId=${tableId}`,
  );
  expect(deleted.ok(), `delete failed: ${deleted.status()}`).toBeTruthy();

  // The quota is a live count rather than a high-water mark, so the freed slot
  // is usable immediately.
  expect((await create("allowed again")).status()).toBe(201);
});
