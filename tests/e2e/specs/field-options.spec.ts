import { expect, test } from "@playwright/test";
import { createField, createTable, dataOf, entryPath, freshApp } from "./helpers";

/**
 * B30 — per-field display options + sequential identifiers.
 *
 * The sequential counter is the piece a unit test cannot exercise (it lives
 * in a per-workspace Postgres table, allocated at create time); the rest of
 * the sweep is display-only and covered by unit tests on the plugins.
 */

test("sequential identifiers number records in creation order", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const invoice = await createField(api, workspaceId, appId, tableId, "identicode", "Ref", {
    sequence: true,
    prefix: "INV-",
    pad: 4,
  });

  const created: string[] = [];
  for (let index = 0; index < 3; index++) {
    const response = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: {} },
    });
    expect(response.status()).toBe(201);
    const entry = (await response.json()) as { data: Record<string, unknown> };
    created.push(String(dataOf(entry)[invoice.id]));
  }
  expect(created).toEqual(["INV-0001", "INV-0002", "INV-0003"]);

  // A caller-supplied value wins over allocation…
  const manual = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [invoice.id]: "INV-CUSTOM" } },
  });
  expect(manual.status()).toBe(201);
  expect(dataOf((await manual.json()) as { data: Record<string, unknown> })[invoice.id]).toBe(
    "INV-CUSTOM",
  );

  // …and does not consume a number: the next automatic one continues the run.
  const next = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: {} },
  });
  expect(dataOf((await next.json()) as { data: Record<string, unknown> })[invoice.id]).toBe(
    "INV-0004",
  );
});

test("perParent sequences restart inside each parent record", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  // A sub-table whose records number from 1 within their parent.
  const nested = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/types`, {
    data: { parentId: tableId, kind: "object", name: "Lines" },
  });
  expect(nested.ok()).toBeTruthy();
  const linesId = ((await nested.json()) as { id: string }).id;
  const lineNo = await createField(api, workspaceId, appId, linesId, "identicode", "No", {
    sequence: true,
    perParent: true,
  });

  const parentIds: string[] = [];
  for (let index = 0; index < 2; index++) {
    const parent = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: {} },
    });
    parentIds.push(((await parent.json()) as { id: string }).id);
  }

  const numbersOf = async (parentId: string, count: number) => {
    const out: string[] = [];
    for (let index = 0; index < count; index++) {
      const response = await api.post(entryPath(workspaceId, appId), {
        data: { typeId: linesId, parentId, data: {} },
      });
      expect(response.status()).toBe(201);
      out.push(
        String(dataOf((await response.json()) as { data: Record<string, unknown> })[lineNo.id]),
      );
    }
    return out;
  };

  expect(await numbersOf(parentIds[0]!, 2)).toEqual(["1", "2"]);
  // The second parent starts its own series from 1.
  expect(await numbersOf(parentIds[1]!, 2)).toEqual(["1", "2"]);
});

test("full-path relation labels reach the enriched list", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");

  const entry = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name.id]: "Order 1" } },
  });
  expect(entry.status()).toBe(201);
  const entryId = ((await entry.json()) as { id: string }).id;

  // A sub-table of the order, and a second root table that references the
  // sub-table with fullPath labels.
  const linesResponse = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/types`,
    { data: { parentId: tableId, kind: "object", name: "Lines" } },
  );
  expect(linesResponse.ok()).toBeTruthy();
  const linesId = ((await linesResponse.json()) as { id: string }).id;
  const lineName = await createField(api, workspaceId, appId, linesId, "text", "Line");
  const line = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: linesId, parentId: entryId, data: { [lineName.id]: "Widget" } },
  });
  expect(line.status()).toBe(201);
  const lineId = ((await line.json()) as { id: string }).id;

  const refs = await createTable(api, workspaceId, appId, "Refs");
  const link = await createField(api, workspaceId, appId, refs.id, "objectselect", "Line", {
    targetTypeId: linesId,
    fullPath: true,
  });
  const referring = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: refs.id, data: { [link.id]: lineId } },
  });
  expect(referring.status()).toBe(201);

  const list = await api.get(`${entryPath(workspaceId, appId)}?typeId=${refs.id}&resolve=refs`);
  expect(list.ok()).toBeTruthy();
  const body = (await list.json()) as { refs?: Record<string, string> };
  // "Order 1 | Widget" — the parent's label in front (legacy showfullLink).
  expect(body.refs?.[lineId]).toBe("Order 1 | Widget");
});
