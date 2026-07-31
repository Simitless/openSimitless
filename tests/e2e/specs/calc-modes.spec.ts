import { expect, test } from "@playwright/test";
import { createField, dataOf, entryPath, freshApp, oneEntryPath } from "./helpers";

/**
 * Calculation modes (legacy calc / initcalc / manualcalc) and read-only
 * fields (legacy `ro`). The mode decides WHEN a formula runs; readOnly
 * decides WHO may change a value after creation (nobody).
 */

async function setup(mode?: string) {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const price = await createField(api, workspaceId, appId, tableId, "number", "Price");
  const total = await createField(api, workspaceId, appId, tableId, "calculation", "Total", {
    formula: `{{${price.id}}} * 2`,
    ...(mode ? { mode } : {}),
  });
  return { api, workspaceId, appId, tableId, price: price.id, total: total.id };
}

test("auto mode (default): recomputes on every write", async () => {
  const { api, workspaceId, appId, tableId, price, total } = await setup();
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [price]: 10 } },
  });
  const entry = (await created.json()) as { id: string; data: Record<string, unknown> };
  expect(dataOf(entry)[total]).toBe(20);

  const updated = await api.patch(oneEntryPath(workspaceId, appId, tableId, entry.id), {
    data: { data: { [price]: 25 } },
  });
  expect(dataOf((await updated.json()) as { data: Record<string, unknown> })[total]).toBe(50);
});

test("init mode: computes at creation, then hand corrections survive everything", async () => {
  const { api, workspaceId, appId, tableId, price, total } = await setup("init");

  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [price]: 10 } },
  });
  const entry = (await created.json()) as { id: string; data: Record<string, unknown> };
  expect(dataOf(entry)[total], "seeded from the formula at creation").toBe(20);

  // A hand correction is accepted — the field is editable after creation.
  const corrected = await api.patch(oneEntryPath(workspaceId, appId, tableId, entry.id), {
    data: { data: { [total]: 99 } },
  });
  expect(corrected.ok(), await corrected.text()).toBeTruthy();
  expect(dataOf((await corrected.json()) as { data: Record<string, unknown> })[total]).toBe(99);

  // A dependency change does NOT overwrite the correction…
  const dependency = await api.patch(oneEntryPath(workspaceId, appId, tableId, entry.id), {
    data: { data: { [price]: 500 } },
  });
  expect(dataOf((await dependency.json()) as { data: Record<string, unknown> })[total]).toBe(99);

  // …and neither does an explicit recalculation (it would destroy exactly
  // the corrections the mode exists to allow).
  await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}/recalculate`,
    { data: {} },
  );
  const after = await api.get(oneEntryPath(workspaceId, appId, tableId, entry.id));
  // The single-entry GET wraps the row: { entry, refs, users }.
  const afterBody = (await after.json()) as { entry: { data: Record<string, unknown> } };
  expect(dataOf(afterBody.entry)[total]).toBe(99);
});

test("manual mode: only an explicit recalculation computes", async () => {
  const { api, workspaceId, appId, tableId, price, total } = await setup("manual");

  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [price]: 10 } },
  });
  const entry = (await created.json()) as { id: string; data: Record<string, unknown> };
  expect(dataOf(entry)[total], "not computed at creation").toBeUndefined();

  const edited = await api.patch(oneEntryPath(workspaceId, appId, tableId, entry.id), {
    data: { data: { [price]: 30 } },
  });
  expect(
    dataOf((await edited.json()) as { data: Record<string, unknown> })[total],
    "not computed on ordinary writes either",
  ).toBeUndefined();

  const recalc = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}/recalculate`,
    { data: {} },
  );
  expect(recalc.ok(), await recalc.text()).toBeTruthy();
  const after = await api.get(oneEntryPath(workspaceId, appId, tableId, entry.id));
  const afterBody = (await after.json()) as { entry: { data: Record<string, unknown> } };
  expect(dataOf(afterBody.entry)[total]).toBe(60);
});

test("read-only fields: settable at creation, refused after — even for the owner", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const serial = await createField(api, workspaceId, appId, tableId, "text", "Serial", {
    readOnly: true,
  });
  const note = await createField(api, workspaceId, appId, tableId, "text", "Note");

  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [serial.id]: "SN-001", [note.id]: "first" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const entry = (await created.json()) as { id: string };

  // Changing the read-only value is refused — the workspace owner is not exempt.
  const denied = await api.patch(oneEntryPath(workspaceId, appId, tableId, entry.id), {
    data: { data: { [serial.id]: "SN-999" } },
  });
  expect(denied.status()).toBe(403);
  expect(await denied.text()).toContain("read-only");

  // Echoing the unchanged value back passes (full-row saves must not trip).
  const echo = await api.patch(oneEntryPath(workspaceId, appId, tableId, entry.id), {
    data: { data: { [serial.id]: "SN-001", [note.id]: "second" } },
  });
  expect(echo.ok(), await echo.text()).toBeTruthy();
  const data = dataOf((await echo.json()) as { data: Record<string, unknown> });
  expect(data[serial.id]).toBe("SN-001");
  expect(data[note.id]).toBe("second");
});
