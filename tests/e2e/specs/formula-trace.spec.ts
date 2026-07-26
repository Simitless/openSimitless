import { expect, test } from "@playwright/test";
import { addMember, createField, entryPath, freshApp } from "./helpers";

/**
 * Per-node formula trace — the debugger behind "explain this value".
 * Legacy stored the last 10 evaluations per field; this recomputes on demand
 * against a real record, which is always current and needs no storage.
 */

test("traces every sub-expression against a real record", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const price = await createField(api, workspaceId, appId, tableId, "number", "Price");
  const qty = await createField(api, workspaceId, appId, tableId, "number", "Qty");

  const entry = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [price.id]: 100, [qty.id]: 3 } },
  });
  expect(entry.ok()).toBeTruthy();
  const entryId = ((await entry.json()) as { id: string }).id;

  const res = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}/formula-trace`,
    { data: { formula: `round({{${price.id}}} * {{${qty.id}}} + 1, 0)`, entryId } },
  );
  expect(res.ok(), `trace failed: ${res.status()} ${await res.text()}`).toBeTruthy();
  const body = (await res.json()) as {
    value: unknown;
    steps: Record<string, unknown>;
    sample: { entryId: string | null; dummy: boolean };
  };

  expect(body.value).toBe(301);
  expect(body.sample.entryId).toBe(entryId);
  expect(body.sample.dummy).toBe(false);
  // The path-keyed steps are what the builder renders as per-node badges.
  expect(body.steps[""]).toBe(301);
  expect(body.steps["0.0"]).toBe(300); // price * qty
  expect(body.steps["0.0.0"]).toBe(100); // {{price}}
  expect(body.steps["0.0.1"]).toBe(3); // {{qty}}
});

test("localises an error to the failing node and falls back to sample data", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  await createField(api, workspaceId, appId, tableId, "number", "Price");

  // No records in the table: the endpoint traces against dummy values.
  const res = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}/formula-trace`,
    { data: { formula: "1 + nope(2)" } },
  );
  expect(res.ok()).toBeTruthy();
  const body = (await res.json()) as {
    value: unknown;
    steps: Record<string, unknown>;
    sample: { dummy: boolean };
  };
  expect(String(body.value)).toContain("#ERR");
  expect(String(body.steps["1"]), "the failing call is marked").toContain("#ERR");
  expect(body.steps["0"], "healthy siblings keep their values").toBe(1);
  expect(body.sample.dummy).toBe(true);
});

test("resolves the cross-entry context, so backlinks() traces show real rollups", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();

  const child = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/types`, {
    data: { kind: "object", name: "Lines" },
  });
  const childId = ((await child.json()) as { id: string }).id;
  const rel = await createField(api, workspaceId, appId, childId, "objectselect", "Order", {
    targetTypeId: tableId,
  });
  const amount = await createField(api, workspaceId, appId, childId, "number", "Amount");

  const parent = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: {} },
  });
  const parentId = ((await parent.json()) as { id: string }).id;
  for (const value of [10, 32]) {
    await api.post(entryPath(workspaceId, appId), {
      data: { typeId: childId, data: { [rel.id]: parentId, [amount.id]: value } },
    });
  }

  const res = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}/formula-trace`,
    { data: { formula: `sum(backlinks("${rel.id}", "${amount.id}"))`, entryId: parentId } },
  );
  expect(res.ok(), await res.text()).toBeTruthy();
  const body = (await res.json()) as { value: unknown; steps: Record<string, unknown> };
  expect(body.value).toBe(42);
  expect(body.steps["0"], "the backlinks() node shows the actual list").toEqual([10, 32]);
});

test("is refused to members without schema.edit", async () => {
  const owner = await freshApp();
  const member = await addMember(owner.api, owner.workspaceId, "member");
  const res = await member.api.post(
    `/api/workspaces/${owner.workspaceId}/applications/${owner.appId}/types/${owner.tableId}/formula-trace`,
    { data: { formula: "1 + 1" } },
  );
  expect(res.status()).toBe(403);
});
