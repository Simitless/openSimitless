import { expect, test } from "@playwright/test";
import { createField, entryPath, freshApp } from "./helpers";

/**
 * B18 P2 — select-all-matching-filter: `idsOnly=1` on the entries list
 * returns the ids of EVERY matching row (same filters/search/access rules),
 * beyond the page-size cap, so bulk actions can cover the whole result set.
 */

test("idsOnly returns every matching id across pages, honouring filters", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const status = await createField(api, workspaceId, appId, tableId, "text", "Status");

  // 60 rows (> one 50-row page): 40 open, 20 closed.
  for (let i = 0; i < 60; i++) {
    const res = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [status.id]: i % 3 === 0 ? "closed" : "open" } },
    });
    expect(res.ok(), await res.text()).toBeTruthy();
  }

  const base = `${entryPath(workspaceId, appId)}?typeId=${tableId}&idsOnly=1`;
  const all = (await (await api.get(base)).json()) as { ids: string[]; total: number };
  expect(all.total).toBe(60);
  expect(all.ids.length).toBe(60);
  expect(new Set(all.ids).size).toBe(60);

  const filters = encodeURIComponent(
    JSON.stringify([{ fieldId: status.id, op: "eq", value: "open" }]),
  );
  const open = (await (await api.get(`${base}&filters=${filters}`)).json()) as {
    ids: string[];
    total: number;
  };
  expect(open.total).toBe(40);
  expect(open.ids.length).toBe(40);

  // The cap-style limit applies to ids, not the 200-row page cap.
  const capped = (await (await api.get(`${base}&limit=25`)).json()) as {
    ids: string[];
    total: number;
  };
  expect(capped.ids.length).toBe(25);
  expect(capped.total).toBe(60);

  // The full id list drives an id-based bulk action end to end.
  const deleted = await api.post(`${entryPath(workspaceId, appId)}/bulk-delete`, {
    data: { typeId: tableId, ids: open.ids },
  });
  expect(deleted.ok(), await deleted.text()).toBeTruthy();
  const remaining = (await (await api.get(base)).json()) as { total: number };
  expect(remaining.total).toBe(20);
});
