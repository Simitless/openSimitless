import { expect, test, type APIRequestContext } from "@playwright/test";
import { addMember, createField, createTable, entryPath, freshApp } from "./helpers";

/**
 * Configuration history: every config write is snapshotted, versions are
 * hash-chained, and any version can be restored — the config counterpart of
 * entry history.
 *
 * Versions are recorded fire-and-forget on the server (a history write must
 * never slow or fail the config write itself), so reading the list right
 * after a mutation races the insert. `settledVersions` polls until the
 * count holds still across consecutive reads before any count assertion.
 */
async function settledVersions<T = { id: string; action: string }>(
  api: APIRequestContext,
  path: string,
): Promise<T[]> {
  let previous = -1;
  for (let attempt = 0; attempt < 20; attempt++) {
    const versions = (await (await api.get(path)).json()) as T[];
    if (versions.length === previous) return versions;
    previous = versions.length;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error("config history never settled");
}

test("config writes create versions; unchanged writes do not", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const path = `/api/workspaces/${workspaceId}/applications/${appId}/config-history`;

  await createField(api, workspaceId, appId, tableId, "text", "Title");
  const versions = await settledVersions<{ id: string; action: string; digest: string }>(
    api,
    path,
  );
  expect(versions.length, "creating the app + table + field records versions").toBeGreaterThan(1);
  // Newest first, and each version is chained.
  expect(versions[0]?.action).toBe("type.created");

  // A PATCH that changes nothing about the definition records no new version.
  const before = versions.length;
  await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { labels: [] },
  });
  const after = (await settledVersions(api, path)).length;
  expect(after, "a no-op config write must not add a version").toBe(before);
});

test("a deleted field can be restored from an earlier version", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const doomed = await createField(api, workspaceId, appId, tableId, "text", "Important");
  const path = `/api/workspaces/${workspaceId}/applications/${appId}/config-history`;

  // The version that still has the field (settled, so it includes the create).
  const withField = (await settledVersions(api, path))[0]!;

  await api.delete(`/api/workspaces/${workspaceId}/applications/${appId}/types/${doomed.id}`);
  const afterDelete = await api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/types`,
  );
  expect(JSON.stringify(await afterDelete.json())).not.toContain("Important");

  const restored = await api.post(`${path}/${withField.id}/restore`);
  expect(restored.ok(), `restore failed: ${restored.status()} ${await restored.text()}`).toBeTruthy();

  const afterRestore = await api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/types`,
  );
  const nodes = (await afterRestore.json()) as { id: string; name: string }[];
  const back = nodes.find((node) => node.name === "Important");
  expect(back, "the field returns").toBeTruthy();
  // Critically, it returns with its ORIGINAL id — entry data is keyed by field
  // id, so a restore that minted a new id would orphan every stored value.
  expect(back?.id).toBe(doomed.id);
});

test("restore refuses to strand records unless forced", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const path = `/api/workspaces/${workspaceId}/applications/${appId}/config-history`;
  // Snapshot taken BEFORE a second table exists.
  const early = (await settledVersions(api, path))[0]!;

  const later = await createTable(api, workspaceId, appId, "Added later");
  const field = await createField(api, workspaceId, appId, later.id, "text", "Note");
  await api.post(entryPath(workspaceId, appId), {
    data: { typeId: later.id, data: { [field.id]: "has data" } },
  });

  // Restoring the early version would drop a table that holds records.
  const refused = await api.post(`${path}/${early.id}/restore`);
  expect(refused.status()).toBe(409);
  const body = (await refused.json()) as { tables: { name: string; entries: number }[] };
  expect(body.tables.some((t) => t.entries > 0)).toBe(true);

  // Forcing it through is allowed and explicit.
  const forced = await api.post(`${path}/${early.id}/restore?force=true`);
  expect(forced.ok()).toBeTruthy();
});

test("config history is admin-gated", async () => {
  const { api: owner, workspaceId, appId } = await freshApp();
  const member = await addMember(owner, workspaceId, "member");
  const res = await member.api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/config-history`,
  );
  expect(res.status(), "a definition exposes ACL rules — admin only").toBe(403);
});
