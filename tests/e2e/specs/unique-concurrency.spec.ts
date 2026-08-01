import { expect, test } from "@playwright/test";
import { createField, dataOf, entryPath, freshApp } from "./helpers";

/**
 * H3 — the advisory-lock unique enforcement must survive concurrency: firing N
 * simultaneous creates with the SAME value into a `unique` field must leave
 * exactly ONE record, not N (the old check-then-insert let them all through).
 */
test("concurrent creates of the same unique value: exactly one wins", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const field = await createField(api, workspaceId, appId, tableId, "text", "SKU", {
    unique: true,
  });

  const path = entryPath(workspaceId, appId);
  const body = { typeId: tableId, data: { [field.id]: "DUPLICATE-VALUE" } };

  // Fire them all at once so they race the check-then-insert window.
  const responses = await Promise.all(
    Array.from({ length: 8 }, () => api.post(path, { data: body })),
  );
  const created = responses.filter((r) => r.status() === 201);
  const rejected = responses.filter((r) => r.status() === 422);

  expect(created.length, "exactly one create should succeed").toBe(1);
  expect(rejected.length, "the rest must be rejected as duplicates").toBe(responses.length - 1);

  // And the table really holds a single row for that value.
  const list = await api.get(`${path}?typeId=${tableId}`);
  expect(list.ok()).toBeTruthy();
  const rows = (await list.json()) as { data: Record<string, unknown> }[];
  const matches = rows.filter((row) => dataOf(row)[field.id] === "DUPLICATE-VALUE");
  expect(matches.length).toBe(1);
});

/**
 * A distinct value alongside the duplicate must still be insertable — the lock
 * is per (type, field, value), not a table-wide gate.
 */
test("a different unique value is unaffected by a contended one", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const field = await createField(api, workspaceId, appId, tableId, "text", "SKU", {
    unique: true,
  });
  const path = entryPath(workspaceId, appId);

  const [a, b] = await Promise.all([
    api.post(path, { data: { typeId: tableId, data: { [field.id]: "AAA" } } }),
    api.post(path, { data: { typeId: tableId, data: { [field.id]: "BBB" } } }),
  ]);
  expect(a.status()).toBe(201);
  expect(b.status()).toBe(201);
});
