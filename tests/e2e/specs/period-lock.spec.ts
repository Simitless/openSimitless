import { expect, test } from "@playwright/test";
import { createField, entryPath, freshApp, oneEntryPath } from "./helpers";

/**
 * Period locking — "entries dated on or before March 31 are settled". The
 * close-the-month story: a frozen record refuses edits and deletes, nothing
 * new can be dated into the period, lines settle with their parent, and
 * reopening (moving the day back) frees everything — the lock is config,
 * not a ratchet.
 */

async function journal() {
  const app = await freshApp();
  const { api, workspaceId, appId, tableId } = app;
  const on = await createField(api, workspaceId, appId, tableId, "date", "On");
  const memo = await createField(api, workspaceId, appId, tableId, "text", "Memo");
  const lines = await createField(api, workspaceId, appId, tableId, "object", "Lines");
  const amount = await createField(api, workspaceId, appId, lines.id, "number", "Amount");

  const record = async (day: string, note: string) => {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [on.id]: day, [memo.id]: note } },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
    return ((await created.json()) as { id: string }).id;
  };
  const march = await record("2026-03-12", "March");
  const april = await record("2026-04-02", "April");

  const close = async (until: string | null) => {
    const saved = await api.patch(
      `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}`,
      {
        data: { config: until ? { periodLock: { fieldId: on.id, until } } : { periodLock: null } },
      },
    );
    expect(saved.ok(), await saved.text()).toBeTruthy();
  };

  return { ...app, on, memo, lines, amount, march, april, close };
}

test("closing a month freezes its records: no edit, no delete, no backdating", async () => {
  const { api, workspaceId, appId, tableId, on, memo, march, april, close } = await journal();
  await close("2026-03-31");

  // The March record is settled.
  const edit = await api.patch(oneEntryPath(workspaceId, appId, tableId, march), {
    data: { data: { [memo.id]: "revised" } },
  });
  expect(edit.status()).toBe(422);
  expect(await edit.text()).toContain("closed through 2026-03-31");

  const gone = await api.delete(oneEntryPath(workspaceId, appId, tableId, march));
  expect(gone.status()).toBe(422);

  // April is open.
  const aprilEdit = await api.patch(oneEntryPath(workspaceId, appId, tableId, april), {
    data: { data: { [memo.id]: "fine" } },
  });
  expect(aprilEdit.ok(), await aprilEdit.text()).toBeTruthy();

  // Nothing new may be dated into the closed period…
  const backdated = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [on.id]: "2026-03-30", [memo.id]: "sneaky" } },
  });
  expect(backdated.status()).toBe(422);
  expect(await backdated.text()).toContain("cannot date a record into the closed period");

  // …and an open record cannot be moved back in.
  const moveBack = await api.patch(oneEntryPath(workspaceId, appId, tableId, april), {
    data: { data: { [on.id]: "2026-03-15" } },
  });
  expect(moveBack.status()).toBe(422);
});

test("lines settle with their parent, and reopening frees everything", async () => {
  const { api, workspaceId, appId, tableId, memo, lines, amount, march, close } = await journal();

  // A line under the March entry, added while the books are open.
  const line = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: lines.id, parentId: march, data: { [amount.id]: 100 } },
  });
  expect(line.ok(), await line.text()).toBeTruthy();
  const { id: lineId } = (await line.json()) as { id: string };

  await close("2026-03-31");

  // The line is settled with its parent: no edit, no delete, no new sibling.
  const lineEdit = await api.patch(oneEntryPath(workspaceId, appId, lines.id, lineId), {
    data: { data: { [amount.id]: 999 } },
  });
  expect(lineEdit.status()).toBe(422);
  expect(await lineEdit.text()).toContain("belongs to a record dated 2026-03-12");

  expect((await api.delete(oneEntryPath(workspaceId, appId, lines.id, lineId))).status()).toBe(422);

  const newLine = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: lines.id, parentId: march, data: { [amount.id]: 5 } },
  });
  expect(newLine.status()).toBe(422);

  // Reopen the month: everything above is allowed again.
  await close(null);
  const freed = await api.patch(oneEntryPath(workspaceId, appId, tableId, march), {
    data: { data: { [memo.id]: "reopened" } },
  });
  expect(freed.ok(), await freed.text()).toBeTruthy();
  const lineFreed = await api.patch(oneEntryPath(workspaceId, appId, lines.id, lineId), {
    data: { data: { [amount.id]: 999 } },
  });
  expect(lineFreed.ok(), await lineFreed.text()).toBeTruthy();
});

test("a workflow cannot write into a closed period either", async () => {
  const { api, workspaceId, appId, tableId, memo, march, close } = await journal();
  await close("2026-03-31");

  const workflow = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/workflows`,
    {
      data: {
        name: "Touch a settled record",
        trigger: { kind: "manual", typeId: tableId },
        actions: [{ kind: "updateEntry", config: { data: { [memo.id]: "rewritten" } } }],
        enabled: true,
      },
    },
  );
  expect(workflow.ok(), await workflow.text()).toBeTruthy();
  const { id: workflowId } = (await workflow.json()) as { id: string };

  const run = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/workflows/${workflowId}/run`,
    { data: { entryId: march, typeId: tableId } },
  );
  expect(run.ok(), await run.text()).toBeTruthy();

  // The engine skipped the write; the record still says "March".
  const rows = (await (
    await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`)
  ).json()) as { id: string; data: Record<string, { value: unknown }> }[];
  expect(rows.find((row) => row.id === march)?.data[memo.id]?.value).toBe("March");
});
