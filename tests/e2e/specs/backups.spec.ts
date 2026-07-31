import { expect, test } from "@playwright/test";
import { addMember, createField, dataOf, entryPath, freshApp } from "./helpers";

/**
 * Workspace backups & one-click restore: take a snapshot, list the catalog,
 * read its manifest, and restore an app as a NEW app with every id remapped
 * (including entry ids referenced by relation values).
 */

function backupsPath(workspaceId: string): string {
  return `/api/workspaces/${workspaceId}/backups`;
}

test("snapshot → manifest → restore roundtrip remaps entry references", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const friend = await createField(api, workspaceId, appId, tableId, "objectselect", "Friend", {
    targetTypeId: tableId,
  });

  const first = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name.id]: "Ada" } },
  });
  const firstId = ((await first.json()) as { id: string }).id;
  const second = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name.id]: "Grace", [friend.id]: firstId } },
  });
  expect(second.status(), await second.text()).toBe(201);

  // Take a snapshot now (works with the nightly sweep off).
  const taken = await api.post(backupsPath(workspaceId), { data: {} });
  expect(taken.status(), await taken.text()).toBe(201);
  const backup = (await taken.json()) as {
    id: string;
    status: string;
    appCount: number;
    entryCount: number;
    bytes: number;
  };
  expect(backup.status).toBe("ok");
  expect(backup.appCount).toBe(1);
  expect(backup.entryCount).toBe(2);
  expect(backup.bytes).toBeGreaterThan(0);

  // The catalog lists it; the manifest names the app inside.
  const listed = (await (await api.get(backupsPath(workspaceId))).json()) as { id: string }[];
  expect(listed.map((row) => row.id)).toContain(backup.id);
  const manifest = (await (
    await api.get(`${backupsPath(workspaceId)}/${backup.id}/manifest`)
  ).json()) as { apps: { id: string; entryCount: number }[] };
  expect(manifest.apps).toHaveLength(1);
  expect(manifest.apps[0]).toMatchObject({ id: appId, entryCount: 2 });

  // Restore as a new app.
  const restored = await api.post(`${backupsPath(workspaceId)}/${backup.id}/restore`, {
    data: { appId },
  });
  expect(restored.status(), await restored.text()).toBe(201);
  const newApp = (await restored.json()) as {
    id: string;
    name: string;
    restoredEntries: number;
  };
  expect(newApp.id).not.toBe(appId);
  expect(newApp.name).toContain("(restored)");
  expect(newApp.restoredEntries).toBe(2);

  // The copy has its own type tree and its own entries…
  const typeRows = (await (
    await api.get(`/api/workspaces/${workspaceId}/applications/${newApp.id}/types`)
  ).json()) as { id: string; name: string; kind: string }[];
  const newTable = typeRows.find((row) => row.kind === "object");
  const newName = typeRows.find((row) => row.name === "Name");
  const newFriend = typeRows.find((row) => row.name === "Friend");
  expect(newTable && newName && newFriend).toBeTruthy();
  expect(newName!.id).not.toBe(name.id);

  const restoredRows = (await (
    await api.get(`${entryPath(workspaceId, newApp.id)}?typeId=${newTable!.id}`)
  ).json()) as { id: string; data: Record<string, unknown> }[];
  expect(restoredRows).toHaveLength(2);
  for (const item of restoredRows) expect(item.id).toMatch(/^rec_/);
  const restoredAda = restoredRows.find((item) => dataOf(item)[newName!.id] === "Ada");
  const restoredGrace = restoredRows.find((item) => dataOf(item)[newName!.id] === "Grace");
  expect(restoredAda && restoredGrace).toBeTruthy();
  // …and the relation value follows the remap: Grace's friend is the NEW Ada.
  expect(dataOf(restoredGrace!)[newFriend!.id]).toBe(restoredAda!.id);
  expect(dataOf(restoredGrace!)[newFriend!.id]).not.toBe(firstId);

  // The original app is untouched.
  const originalRows = (await (
    await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`)
  ).json()) as { id: string }[];
  expect(originalRows).toHaveLength(2);
});

test("restore still works after the source app was deleted", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name.id]: "sole survivor" } },
  });

  const backup = (await (await api.post(backupsPath(workspaceId), { data: {} })).json()) as {
    id: string;
  };
  const deleted = await api.delete(`/api/workspaces/${workspaceId}/applications/${appId}`);
  expect(deleted.status()).toBe(204);

  const restored = await api.post(`${backupsPath(workspaceId)}/${backup.id}/restore`, {
    data: { appId },
  });
  expect(restored.status(), await restored.text()).toBe(201);
  const newApp = (await restored.json()) as { id: string; restoredEntries: number };
  expect(newApp.restoredEntries).toBe(1);
  const typeRows = (await (
    await api.get(`/api/workspaces/${workspaceId}/applications/${newApp.id}/types`)
  ).json()) as { id: string; kind: string }[];
  const newTable = typeRows.find((row) => row.kind === "object");
  const rows = (await (
    await api.get(`${entryPath(workspaceId, newApp.id)}?typeId=${newTable!.id}`)
  ).json()) as unknown[];
  expect(rows).toHaveLength(1);
});

test("backups are admin-only; unknown apps and backups 404", async () => {
  const { api, workspaceId, appId } = await freshApp();
  const member = await addMember(api, workspaceId, "member");
  expect((await member.api.get(backupsPath(workspaceId))).status()).toBe(403);
  expect((await member.api.post(backupsPath(workspaceId), { data: {} })).status()).toBe(403);

  const backup = (await (await api.post(backupsPath(workspaceId), { data: {} })).json()) as {
    id: string;
  };
  // A well-formed but unknown app id is not in the snapshot.
  const missingApp = await api.post(`${backupsPath(workspaceId)}/${backup.id}/restore`, {
    data: { appId: `app_${"0".repeat(26)}` },
  });
  expect(missingApp.status()).toBe(404);
  // A well-formed but unknown backup id.
  const missingBackup = await api.post(
    `${backupsPath(workspaceId)}/bak_${"0".repeat(26)}/restore`,
    { data: { appId } },
  );
  expect(missingBackup.status()).toBe(404);
});
