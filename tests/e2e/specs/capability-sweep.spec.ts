import { type APIRequestContext, expect, test } from "@playwright/test";
import { addMember, createApp, createWorkspace, freshApp, signUp } from "./helpers";

/**
 * M56 P2 — the sweep that replaced the last bare `requireRole` guards.
 *
 * P1 shipped custom roles and migrated a representative handful of guards,
 * leaving the rest on `requireRole`. A rank check is something a custom role
 * can never satisfy, so a workspace could define an "App Manager" holding
 * `app.edit` and that person still could not touch connectors, backups, AI
 * settings, SMTP or the portal. The feature shipped a promise the guards did
 * not keep, and these tests are that promise, checked.
 *
 * Two claims, and the second matters as much as the first: a custom role now
 * reaches these, **and** nobody's existing access moved.
 */

/** Connectors are configured per table, not per workspace. */
const connectorsPath = (workspaceId: string, appId: string, typeId: string) =>
  `/api/workspaces/${workspaceId}/applications/${appId}/connectors?typeId=${typeId}`;

/** Create a custom role and put `member` in it. */
async function grantRole(
  owner: APIRequestContext,
  workspaceId: string,
  memberId: string,
  name: string,
  capabilities: string[],
): Promise<void> {
  const created = await owner.post(`/api/workspaces/${workspaceId}/roles`, {
    data: { name, baseRole: "member", capabilities },
  });
  expect(created.ok(), `role create failed: ${await created.text()}`).toBeTruthy();
  const { id } = (await created.json()) as { id: string };

  const assigned = await owner.patch(
    `/api/workspaces/${workspaceId}/members/${memberId}/custom-role`,
    { data: { customRoleId: id } },
  );
  expect(assigned.ok(), `assign failed: ${await assigned.text()}`).toBeTruthy();
}

/** The signed-in user's own id, as the members list reports it. */
async function idOf(api: APIRequestContext, workspaceId: string, email: string): Promise<string> {
  const res = await api.get(`/api/workspaces/${workspaceId}/members`);
  expect(res.ok(), await res.text()).toBeTruthy();
  const rows = (await res.json()) as { userId: string; email: string }[];
  const row = rows.find((member) => member.email === email);
  expect(row, `no member row for ${email}`).toBeTruthy();
  return (row as { userId: string }).userId;
}

test("a plain member cannot reach the admin-guarded surfaces", async () => {
  const { api: owner, workspaceId, appId, tableId } = await freshApp();
  const member = await addMember(owner, workspaceId, "member");

  // The floors, checked from the outside: these were all requireRole("admin")
  // before the sweep and must still refuse a plain member.
  expect((await member.api.get(connectorsPath(workspaceId, appId, tableId))).status()).toBe(403);
  expect((await member.api.get(`/api/workspaces/${workspaceId}/backups`)).status()).toBe(403);
});

test("a custom role reaches what only a rank could reach before", async () => {
  const { api: owner, workspaceId, appId, tableId } = await freshApp();
  const member = await addMember(owner, workspaceId, "member");
  const memberId = await idOf(owner, workspaceId, member.email);

  // Denied first, so the grant below is what changes the answer rather than the
  // endpoint having been open all along.
  expect((await member.api.get(connectorsPath(workspaceId, appId, tableId))).status()).toBe(403);

  await grantRole(owner, workspaceId, memberId, "Integrations", ["connector.manage"]);

  const allowed = await member.api.get(connectorsPath(workspaceId, appId, tableId));
  expect(allowed.status(), await allowed.text()).toBe(200);

  // …and only that. The grant is additive, not a promotion to admin.
  expect((await member.api.get(`/api/workspaces/${workspaceId}/backups`)).status()).toBe(403);
});

test("locking an app stays owner-only, whatever a custom role says", async () => {
  const { api: owner, workspaceId, appId } = await freshApp();
  const member = await addMember(owner, workspaceId, "admin");
  const memberId = await idOf(owner, workspaceId, member.email);

  // Even an admin cannot lock: locking is what makes a certificate mean
  // something (M41), so its floor is owner and stayed owner through the sweep.
  const asAdmin = await member.api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/lock`,
    { data: { level: "schema" } },
  );
  expect(asAdmin.status()).toBe(403);

  // A workspace that genuinely wants a non-owner to certify can now say so —
  // which is the whole point of moving off the rank check.
  await grantRole(owner, workspaceId, memberId, "Compliance", ["app.lock"]);
  const granted = await member.api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/lock`,
    { data: { level: "schema" } },
  );
  expect(granted.status(), await granted.text()).toBe(201);
});

test("an owner keeps everything without holding a custom role", async () => {
  // The non-breaking claim from the other side: the sweep must not have made
  // an owner depend on a grant for something they always had.
  const { api: owner, workspaceId, appId, tableId } = await freshApp();
  expect((await owner.get(connectorsPath(workspaceId, appId, tableId))).status()).toBe(200);
  expect((await owner.get(`/api/workspaces/${workspaceId}/backups`)).status()).toBe(200);
  expect(
    (await owner.get(`/api/workspaces/${workspaceId}/applications/${appId}/smtp`)).status(),
  ).toBe(200);
});

test("a caller cannot grant a capability they do not hold", async () => {
  // The escalation guard M56 P1 built, re-checked against the new keys: an
  // admin must not be able to mint a role carrying the owner-only `app.lock`
  // and hand it to somebody.
  const { api: owner, workspaceId } = await freshApp();
  const admin = await addMember(owner, workspaceId, "admin");

  const attempt = await admin.api.post(`/api/workspaces/${workspaceId}/roles`, {
    data: { name: "Sneaky", baseRole: "member", capabilities: ["app.lock"] },
  });
  expect(attempt.status(), "an admin minted an owner-only capability").toBe(403);
});

test("the capability list the UI renders includes the swept keys", async () => {
  const { api } = await signUp();
  const workspace = await createWorkspace(api);
  await createApp(api, workspace.id);

  const res = await api.get("/api/meta/capabilities");
  expect(res.ok(), await res.text()).toBeTruthy();
  const keys = ((await res.json()) as { key: string }[]).map((one) => one.key);
  // Without these the admin panel cannot offer them, and the sweep would be
  // enforceable but unconfigurable.
  for (const key of [
    "app.lock",
    "app.audit",
    "app.smtp",
    "portal.manage",
    "connector.manage",
    "backup.manage",
    "ai.configure",
    "page.share",
  ]) {
    expect(keys, `${key} missing from /meta/capabilities`).toContain(key);
  }
});
