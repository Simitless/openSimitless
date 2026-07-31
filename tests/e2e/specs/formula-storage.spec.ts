import { expect, test } from "@playwright/test";
import { createField, dataOf, entryPath, freshApp, oneEntryPath } from "./helpers";

/**
 * Formulas are stored as a JSON tree, not as text.
 *
 * The tree is what a graphical node editor reads and writes; text is a
 * projection of it. These check the wiring end to end — that a formula written
 * as text really is canonicalised on the way in, that a tree posted directly
 * computes, and that a syntax error is refused at save time instead of becoming
 * `#ERR:` on every row of the table.
 */

type Node = {
  kind: string;
  op?: string;
  name?: string;
  field?: string;
  value?: unknown;
  args?: Node[];
  left?: Node;
  right?: Node;
};

async function setup() {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const price = await createField(api, workspaceId, appId, tableId, "number", "Price");
  const qty = await createField(api, workspaceId, appId, tableId, "number", "Qty");
  return { api, workspaceId, appId, tableId, price: price.id, qty: qty.id };
}

test("a formula written as text is stored as a tree", async () => {
  const { api, workspaceId, appId, tableId, price, qty } = await setup();

  const created = await createField(api, workspaceId, appId, tableId, "calculation", "Total", {
    formula: `{{${price}}} * {{${qty}}}`,
  });

  const types = await api.get(`/api/workspaces/${workspaceId}/applications/${appId}/types`);
  const rows = (await types.json()) as {
    id: string;
    config: { tree?: { v: number; root: Node } };
  }[];
  const stored = rows.find((row) => row.id === created.id);
  expect(stored?.config.tree, "text must be canonicalised into a tree on save").toBeTruthy();
  expect(stored?.config.tree?.v).toBe(1);
  expect(stored?.config.tree?.root).toEqual({
    kind: "binary",
    op: "*",
    left: { kind: "field", field: price },
    right: { kind: "field", field: qty },
  });

  // …and it computes.
  const entry = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [price]: 7, [qty]: 6 } },
  });
  expect(entry.ok(), `create failed: ${entry.status()} ${await entry.text()}`).toBeTruthy();
  const row = (await entry.json()) as { data: Record<string, unknown> };
  expect(dataOf(row)[created.id]).toBe(42);
});

test("a tree posted directly computes, with no text spelling at all", async () => {
  const { api, workspaceId, appId, tableId, price, qty } = await setup();

  // Exactly what a graphical node editor would send: no `formula` key.
  const created = await createField(api, workspaceId, appId, tableId, "calculation", "Total", {
    tree: {
      v: 1,
      root: {
        kind: "call",
        name: "round",
        args: [
          {
            kind: "binary",
            op: "*",
            left: { kind: "field", field: price },
            right: { kind: "field", field: qty },
          },
          { kind: "literal", value: 1 },
        ],
      },
    },
  });

  const entry = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [price]: 2.5, [qty]: 3 } },
  });
  expect(entry.ok(), `create failed: ${entry.status()} ${await entry.text()}`).toBeTruthy();
  const row = (await entry.json()) as { data: Record<string, unknown> };
  expect(dataOf(row)[created.id]).toBe(7.5);
});

test("a syntax error is refused at save time, not stored", async () => {
  const { api, workspaceId, appId, tableId } = await setup();

  const res = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/types`, {
    data: { parentId: tableId, kind: "calculation", name: "Broken", config: { formula: "1 +" } },
  });
  expect(res.status(), "a formula that cannot parse must not be saved").toBe(400);
  expect((await res.json()) as { error: string }).toHaveProperty("error");
  expect(JSON.stringify(await res.json())).toContain("formula");
});

/**
 * Regression: whether the host resolves the cross-entry context used to be
 * decided by a regex over the formula TEXT. A tree-stored `backlinks()` matches
 * no text, so the context would not be resolved and the rollup would silently
 * evaluate over an empty list — a wrong number, not an error.
 */
test("a tree-stored backlinks() rollup still gets its context resolved", async () => {
  const { api, workspaceId, appId, tableId } = await setup();

  // A child table with a relation back to the parent, and an amount to roll up.
  const child = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/types`, {
    data: { kind: "object", name: "Lines" },
  });
  const childId = ((await child.json()) as { id: string }).id;
  const rel = await createField(api, workspaceId, appId, childId, "objectselect", "Order", {
    targetTypeId: tableId,
  });
  const amount = await createField(api, workspaceId, appId, childId, "number", "Amount");

  const total = await createField(api, workspaceId, appId, tableId, "calculation", "Total", {
    tree: {
      v: 1,
      root: {
        kind: "call",
        name: "sum",
        args: [
          {
            kind: "call",
            name: "backlinks",
            args: [
              { kind: "literal", value: rel.id },
              { kind: "literal", value: amount.id },
            ],
          },
        ],
      },
    },
  });

  const parent = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: {} },
  });
  expect(parent.ok(), `parent create failed: ${await parent.text()}`).toBeTruthy();
  const parentId = ((await parent.json()) as { id: string }).id;

  for (const value of [10, 32]) {
    const line = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: childId, data: { [rel.id]: parentId, [amount.id]: value } },
    });
    expect(line.ok(), `line create failed: ${await line.text()}`).toBeTruthy();
  }

  // The dependency recompute that refreshes the parent's rollup runs
  // asynchronously after the line writes — poll rather than race it.
  await expect
    .poll(
      async () => {
        const reread = await api.get(oneEntryPath(workspaceId, appId, tableId, parentId));
        // The single-entry GET wraps the row: { entry, refs, users }.
        const row = (await reread.json()) as { entry?: { data: Record<string, unknown> } };
        return row.entry ? dataOf(row.entry)[total.id] : undefined;
      },
      { timeout: 15_000, message: "the rollup must see the related rows, not an empty list" },
    )
    .toBe(42);
});
