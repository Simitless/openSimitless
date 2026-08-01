import { expect, test } from "@playwright/test";
import { createField, dataOf, entryPath, freshApp } from "./helpers";

/** B19 — nested-table import with a parent column + per-column converters. */

test("imports rows under parents named by a CSV column, with comma decimals", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const orderName = await createField(api, workspaceId, appId, tableId, "text", "Order");

  const lines = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/types`, {
    data: { parentId: tableId, kind: "object", name: "Lines" },
  });
  const linesId = ((await lines.json()) as { id: string }).id;
  const item = await createField(api, workspaceId, appId, linesId, "text", "Item");
  const amount = await createField(api, workspaceId, appId, linesId, "number", "Amount");

  const parents: Record<string, string> = {};
  for (const label of ["A-1", "A-2"]) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [orderName.id]: label } },
    });
    parents[label] = ((await created.json()) as { id: string }).id;
  }

  // Column 0 = item, column 1 = comma-decimal amount, column 2 = parent label.
  const res = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/import`, {
    data: {
      typeId: linesId,
      columns: [item.id, amount.id, null],
      columnOptions: [null, { decimalComma: true }, null],
      parentColumn: 2,
      rows: [
        ["Bolt", "1,50", "A-1"],
        ["Nut", "2 000,25", "A-2"],
        ["Ghost", "3,00", "NO-SUCH-ORDER"],
      ],
    },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  const outcome = (await res.json()) as {
    imported: number;
    failed: number;
    errors: { row: number; messages: string[] }[];
  };
  expect(outcome.imported).toBe(2);
  expect(outcome.failed).toBe(1);
  expect(outcome.errors[0]?.messages.join(" ")).toContain("NO-SUCH-ORDER");

  // The rows landed under the right parents with converted numbers.
  const list = await api.get(`${entryPath(workspaceId, appId)}?typeId=${linesId}`);
  const rows = (await list.json()) as {
    parentId: string | null;
    data: Record<string, unknown>;
  }[];
  const bolt = rows.find((row) => dataOf(row)[item.id] === "Bolt");
  expect(bolt?.parentId).toBe(parents["A-1"]);
  expect(dataOf(bolt!)[amount.id]).toBe(1.5);
  const nut = rows.find((row) => dataOf(row)[item.id] === "Nut");
  expect(nut?.parentId).toBe(parents["A-2"]);
  expect(dataOf(nut!)[amount.id]).toBe(2000.25);
});

test("nested import without any parent info is refused", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const sub = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/types`, {
    data: { parentId: tableId, kind: "object", name: "Sub" },
  });
  const subId = ((await sub.json()) as { id: string }).id;
  const field = await createField(api, workspaceId, appId, subId, "text", "Name");

  const res = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/import`, {
    data: { typeId: subId, columns: [field.id], rows: [["x"]] },
  });
  expect(res.status()).toBe(400);
  expect(await res.text()).toContain("nested");
});
