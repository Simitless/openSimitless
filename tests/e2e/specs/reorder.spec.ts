import { expect, test } from "@playwright/test";
import { addMember, createField, dataOf, entryPath, freshApp } from "./helpers";

/**
 * B32 direct manipulation — the server half of drag-to-reorder. The gesture
 * itself is browser-driven; what has to hold whatever the gesture was is
 * that the renumber is atomic, scoped to the ids sent, and refuses the same
 * things a form save refuses.
 */

const reorderPath = (workspaceId: string, appId: string, typeId: string) =>
  `/api/workspaces/${workspaceId}/applications/${appId}/types/${typeId}/reorder`;

test("renumbers the ids it is given, 1…N, leaving other rows alone", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const position = await createField(api, workspaceId, appId, tableId, "order", "Position");

  const ids: string[] = [];
  for (const label of ["a", "b", "c", "d"]) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [name.id]: label } },
    });
    expect(created.status()).toBe(201);
    ids.push(((await created.json()) as { id: string }).id);
  }

  // Reorder only the first three: d is untouched.
  const reordered = await api.post(reorderPath(workspaceId, appId, tableId), {
    data: { fieldId: position.id, orderedIds: [ids[2]!, ids[0]!, ids[1]!] },
  });
  expect(reordered.status()).toBe(204);

  const list = await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`);
  const rows = (await list.json()) as { id: string; data: Record<string, unknown> }[];
  const positionOf = (id: string) => dataOf(rows.find((row) => row.id === id)!)[position.id];
  expect(positionOf(ids[2]!)).toBe(1);
  expect(positionOf(ids[0]!)).toBe(2);
  expect(positionOf(ids[1]!)).toBe(3);
  expect(positionOf(ids[3]!)).toBeUndefined(); // never in the request, never written

  // Reordering again renumbers from scratch — the field is a position, not a
  // running counter.
  await api.post(reorderPath(workspaceId, appId, tableId), {
    data: { fieldId: position.id, orderedIds: [ids[0]!, ids[1]!, ids[2]!] },
  });
  const after = (await (
    await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`)
  ).json()) as { id: string; data: Record<string, unknown> }[];
  expect(dataOf(after.find((row) => row.id === ids[0]!)!)[position.id]).toBe(1);
  expect(dataOf(after.find((row) => row.id === ids[2]!)!)[position.id]).toBe(3);
});

test("refuses a field that is not an order field, and a read-only one", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const locked = await createField(api, workspaceId, appId, tableId, "order", "Locked", {
    readOnly: true,
  });
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name.id]: "x" } },
  });
  const entryId = ((await created.json()) as { id: string }).id;

  const wrongKind = await api.post(reorderPath(workspaceId, appId, tableId), {
    data: { fieldId: name.id, orderedIds: [entryId] },
  });
  expect(wrongKind.status()).toBe(400);

  // Read-only refuses the drag exactly as it refuses a form save.
  const readOnly = await api.post(reorderPath(workspaceId, appId, tableId), {
    data: { fieldId: locked.id, orderedIds: [entryId] },
  });
  expect(readOnly.status()).toBe(403);
});

test("a viewer cannot reorder someone else's records", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const position = await createField(api, workspaceId, appId, tableId, "order", "Position");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name.id]: "owner's" } },
  });
  const entryId = ((await created.json()) as { id: string }).id;

  // Type-level write ACL: admins only.
  const restricted = await api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}`,
    { data: { config: { acl: { write: "admin" } } } },
  );
  expect(restricted.ok(), await restricted.text()).toBeTruthy();

  const member = await addMember(api, workspaceId, "member");
  const refused = await member.api.post(reorderPath(workspaceId, appId, tableId), {
    data: { fieldId: position.id, orderedIds: [entryId] },
  });
  expect(refused.status()).toBe(403);
});
