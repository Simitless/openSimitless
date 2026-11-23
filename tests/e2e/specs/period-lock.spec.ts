import { expect, test } from "./fixtures";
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

test("a pinned date & time is closed by the day its own zone shows (#401)", async () => {
  // A ledger posted in Tokyo, kept by a workspace in Vancouver, closed through
  // 31 March. Whether a posting is in March is a question about Tokyo's
  // calendar, because that is what the column means for everybody.
  const { api, workspaceId, appId, tableId } = await freshApp();
  const posted = await createField(api, workspaceId, appId, tableId, "datetime", "Posted", {
    zone: "Asia/Tokyo",
  });
  const memo = await createField(api, workspaceId, appId, tableId, "text", "Memo");
  const zoned = await api.patch(`/api/workspaces/${workspaceId}`, {
    data: { defaultZone: "America/Vancouver" },
  });
  expect(zoned.status(), await zoned.text()).toBe(200);
  const closed = await api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}`,
    { data: { config: { periodLock: { fieldId: posted.id, until: "2026-03-31" } } } },
  );
  expect(closed.ok(), await closed.text()).toBeTruthy();

  const post = (instant: string, note: string) =>
    api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [posted.id]: instant, [memo.id]: note } },
    });

  // 01:00 on 1 April in Tokyo (still 31 March in Vancouver): open.
  const april = await post("2026-03-31T16:00:00.000Z", "first thing in April");
  expect(april.status(), await april.text()).toBe(201);

  // 23:00 on 31 March in Tokyo: closed, whatever Vancouver's calendar says.
  const march = await post("2026-03-31T14:00:00.000Z", "last thing in March");
  expect(march.status()).toBe(422);
  expect(await march.text()).toContain("closed through 2026-03-31");

  // And the filter on the column agrees with the lock about which is which.
  const filters = encodeURIComponent(
    JSON.stringify([{ fieldId: posted.id, op: "lte", value: "2026-03-31" }]),
  );
  const inMarch = await api.get(
    `${entryPath(workspaceId, appId)}?typeId=${tableId}&filters=${filters}`,
  );
  expect(inMarch.ok(), await inMarch.text()).toBeTruthy();
  expect(((await inMarch.json()) as unknown[]).length).toBe(0);
});
