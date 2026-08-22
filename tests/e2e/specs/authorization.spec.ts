import { expect, test } from "@playwright/test";
import {
  addMember,
  createApp,
  createField,
  createTable,
  entryPath,
  freshApp,
  proveStepUp,
} from "./helpers";

/**
 * The authorization matrix the unit suite cannot cover: every rule below is a
 * no-op for the owner who creates the fixture, so it can only be proven with a
 * real low-privilege session. These lock in the H1/H7/H8 fixes and the new
 * app-creation gate.
 */

test("a member cannot create apps; an admin can (workspace.createApp gate)", async () => {
  const { api: owner, workspaceId } = await freshApp();

  const member = await addMember(owner, workspaceId, "member");
  const denied = await member.api.post(`/api/workspaces/${workspaceId}/applications`, {
    data: { name: "Sneaky", slug: `sneaky-${Date.now()}` },
  });
  expect(denied.status(), "members must not create apps by default").toBe(403);

  const admin = await addMember(owner, workspaceId, "admin");
  const allowed = await admin.api.post(`/api/workspaces/${workspaceId}/applications`, {
    data: { name: "Fine", slug: `fine-${Date.now()}` },
  });
  expect(allowed.status(), "admins hold workspace.createApp").toBe(201);
});

test("a member cannot instantiate a template either (import route)", async () => {
  const { api: owner, workspaceId } = await freshApp();
  const member = await addMember(owner, workspaceId, "member");

  const res = await member.api.post(`/api/workspaces/${workspaceId}/applications/import`, {
    data: { version: 1, name: "From template", types: [] },
  });
  expect(res.status()).toBe(403);
});

test("a member cannot edit the schema (schema.edit gate)", async () => {
  const { api: owner, workspaceId, appId, tableId } = await freshApp();
  const member = await addMember(owner, workspaceId, "member");

  const addField = await member.api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/types`,
    { data: { parentId: tableId, kind: "text", name: "Sneaky" } },
  );
  expect(addField.status(), "schema mutation is admin-floor").toBe(403);

  const dropTable = await member.api.delete(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}`,
  );
  expect(dropTable.status()).toBe(403);
});

test("field-ACL hidden values are scrubbed from reads AND exports", async () => {
  const { api: owner, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(owner, workspaceId, appId, tableId, "text", "Title");
  // Only admins may read this column.
  const secret = await createField(owner, workspaceId, appId, tableId, "text", "Salary", {
    acl: { read: "admin" },
  });
  await owner.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [title.id]: "Visible", [secret.id]: "TOP-SECRET" } },
  });

  const member = await addMember(owner, workspaceId, "member");
  // B57: get past the step-up gate, or the 403 under test below would be the
  // gate's rather than the ACL's — and the assertion would pass for it.
  await proveStepUp(member.api, member.password);

  // 1. The list read must not carry the hidden value.
  const list = await member.api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`);
  expect(list.ok()).toBeTruthy();
  expect(JSON.stringify(await list.json())).not.toContain("TOP-SECRET");

  // 2. Neither must the CSV export (H1 — this was the leak).
  const csv = await member.api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/export?typeId=${tableId}&format=csv`,
  );
  expect(csv.ok()).toBeTruthy();
  expect(await csv.text(), "export must honour field ACL").not.toContain("TOP-SECRET");

  // 3. Nor the whole-app export.
  const zipJson = await member.api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/export-app?format=json`,
  );
  expect(zipJson.ok()).toBeTruthy();
  expect(await zipJson.text()).not.toContain("TOP-SECRET");
});

test("row-level security applies to exports as well as reads", async () => {
  const { api: owner, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(owner, workspaceId, appId, tableId, "text", "Title");
  // Members may only see rows they created.
  await owner.patch(`/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}`, {
    data: { config: { rowLevel: { read: true } } },
  });
  await owner.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [title.id]: "OWNER-ROW" } },
  });

  const member = await addMember(owner, workspaceId, "member");
  await proveStepUp(member.api, member.password);

  const list = await member.api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`);
  expect(JSON.stringify(await list.json())).not.toContain("OWNER-ROW");

  const csv = await member.api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/export?typeId=${tableId}&format=csv`,
  );
  expect(await csv.text(), "export must honour row-level security").not.toContain("OWNER-ROW");
});

test("a member cannot delete another member's perspective", async () => {
  const { api: owner, workspaceId, appId, tableId } = await freshApp();
  const created = await owner.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives`,
    { data: { typeId: tableId, name: "Owner view", viewKind: "table", config: {} } },
  );
  expect(created.ok()).toBeTruthy();
  const { id } = (await created.json()) as { id: string };

  const member = await addMember(owner, workspaceId, "member");
  const res = await member.api.delete(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives/${id}`,
  );
  expect(res.status(), "perspectives are owner-or-admin managed").toBe(403);
});

test("a member cannot export a table of an app they are excluded from", async () => {
  const { api: owner, workspaceId } = await freshApp();
  const member = await addMember(owner, workspaceId, "member");
  // Proved first on purpose: this test is about app access, so the refusal it
  // asserts has to be the app's and not the step-up gate's.
  await proveStepUp(member.api, member.password);

  // An app restricted to the owner only.
  const restricted = await createApp(owner, workspaceId);
  await owner.patch(`/api/workspaces/${workspaceId}/applications/${restricted.id}`, {
    data: { restrictedTo: [] },
  });
  const table = await createTable(owner, workspaceId, restricted.id);

  const res = await member.api.get(
    `/api/workspaces/${workspaceId}/applications/${restricted.id}/export?typeId=${table.id}&format=csv`,
  );
  expect([403, 404]).toContain(res.status());
});
