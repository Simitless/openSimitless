import { type APIRequestContext, expect, test } from "@playwright/test";
import { addMember, createApp, createField, createTable, freshApp } from "./helpers";

/**
 * M56 P2 — a capability granted in **one place only**.
 *
 * P1 gave a workspace named custom roles; the sweep gave them teeth. Both were
 * still all-or-nothing across the workspace: "App Manager" meant every app,
 * forever, including the ones nobody has made yet. Legacy had per-type rights
 * panels, and the shape people actually want is narrow — edit the CRM's
 * schema, delete records in Invoices but not in Payroll.
 *
 * Scoped grants stay additive: they add a capability inside their scope and
 * never take one away. What these tests hold is the edge of that scope, in
 * both directions.
 */

/** Create a custom role with scoped grants and put `memberId` in it. */
async function grantScopedRole(
  owner: APIRequestContext,
  workspaceId: string,
  memberId: string,
  name: string,
  scopedCapabilities: Record<string, string[]>,
  capabilities: string[] = [],
): Promise<string> {
  const created = await owner.post(`/api/workspaces/${workspaceId}/roles`, {
    data: { name, baseRole: "member", capabilities, scopedCapabilities },
  });
  expect(created.ok(), `role create failed: ${await created.text()}`).toBeTruthy();
  const { id } = (await created.json()) as { id: string };

  const assigned = await owner.patch(
    `/api/workspaces/${workspaceId}/members/${memberId}/custom-role`,
    { data: { customRoleId: id } },
  );
  expect(assigned.ok(), `assign failed: ${await assigned.text()}`).toBeTruthy();
  return id;
}

async function idOf(api: APIRequestContext, workspaceId: string, email: string): Promise<string> {
  const res = await api.get(`/api/workspaces/${workspaceId}/members`);
  expect(res.ok(), await res.text()).toBeTruthy();
  const rows = (await res.json()) as { userId: string; email: string }[];
  const row = rows.find((member) => member.email === email);
  expect(row, `no member row for ${email}`).toBeTruthy();
  return (row as { userId: string }).userId;
}

const addField = (workspaceId: string, appId: string) =>
  `/api/workspaces/${workspaceId}/applications/${appId}/types`;

test("a grant scoped to one app does not reach the app next door", async () => {
  const { api: owner, workspaceId, appId, tableId } = await freshApp();
  const otherApp = await createApp(owner, workspaceId, "Untouched");
  const otherTable = await createTable(owner, workspaceId, otherApp.id, "Other");
  const member = await addMember(owner, workspaceId, "member");
  const memberId = await idOf(owner, workspaceId, member.email);

  // Denied in both apps first, so the grant below is what changes the answer.
  for (const [app, table] of [
    [appId, tableId],
    [otherApp.id, otherTable.id],
  ]) {
    const before = await member.api.post(addField(workspaceId, app as string), {
      data: { parentId: table, kind: "text", name: "Before" },
    });
    expect(before.status()).toBe(403);
  }

  await grantScopedRole(owner, workspaceId, memberId, "CRM Manager", {
    [`app:${appId}`]: ["schema.edit"],
  });

  const inScope = await member.api.post(addField(workspaceId, appId), {
    data: { parentId: tableId, kind: "text", name: "Allowed" },
  });
  expect(inScope.status(), await inScope.text()).toBe(201);

  // The other app is the whole point: an app-scoped grant that leaked would
  // just be the workspace-wide grant with extra words.
  const outOfScope = await member.api.post(addField(workspaceId, otherApp.id), {
    data: { parentId: otherTable.id, kind: "text", name: "Refused" },
  });
  expect(outOfScope.status(), "an app-scoped grant reached another app").toBe(403);
});

test("a grant scoped to one table covers that table's fields, and no other table", async () => {
  const { api: owner, workspaceId, appId, tableId } = await freshApp();
  const payroll = await createTable(owner, workspaceId, appId, "Payroll");
  const member = await addMember(owner, workspaceId, "member");
  const memberId = await idOf(owner, workspaceId, member.email);

  await grantScopedRole(owner, workspaceId, memberId, "Invoices Editor", {
    [`type:${tableId}`]: ["schema.edit"],
  });

  // Adding a field names the FIELD's parent, not the table itself — a grant on
  // a table has to cover its fields, or the rights panel would be lying about
  // what it granted.
  const allowed = await member.api.post(addField(workspaceId, appId), {
    data: { parentId: tableId, kind: "text", name: "Allowed" },
  });
  expect(allowed.status(), await allowed.text()).toBe(201);

  const refused = await member.api.post(addField(workspaceId, appId), {
    data: { parentId: payroll.id, kind: "text", name: "Refused" },
  });
  expect(refused.status(), "a table-scoped grant reached another table").toBe(403);
});

test("editing an existing field of a scoped table is allowed; one of another table is not", async () => {
  // The parent lookup from the other side: the route names the FIELD, and the
  // grant names its table.
  const { api: owner, workspaceId, appId, tableId } = await freshApp();
  const payroll = await createTable(owner, workspaceId, appId, "Payroll");
  const mine = await createField(owner, workspaceId, appId, tableId, "text", "Mine");
  const theirs = await createField(owner, workspaceId, appId, payroll.id, "text", "Theirs");

  const member = await addMember(owner, workspaceId, "member");
  const memberId = await idOf(owner, workspaceId, member.email);
  await grantScopedRole(owner, workspaceId, memberId, "Invoices Editor", {
    [`type:${tableId}`]: ["schema.edit"],
  });

  const renamed = await member.api.patch(`${addField(workspaceId, appId)}/${mine.id}`, {
    data: { name: "Renamed" },
  });
  expect(renamed.status(), await renamed.text()).toBe(200);

  const refused = await member.api.patch(`${addField(workspaceId, appId)}/${theirs.id}`, {
    data: { name: "Renamed" },
  });
  expect(refused.status(), "a table-scoped grant renamed another table's field").toBe(403);
});

test("a scoped grant is still a grant: you cannot hand out what you do not hold", async () => {
  // Narrowing the scope must not be the way around the escalation guard —
  // "app.lock, but only in this one app" is still handing out app.lock.
  const { api: owner, workspaceId, appId } = await freshApp();
  const admin = await addMember(owner, workspaceId, "admin");

  const attempt = await admin.api.post(`/api/workspaces/${workspaceId}/roles`, {
    data: {
      name: "Sneaky",
      baseRole: "member",
      capabilities: [],
      scopedCapabilities: { [`app:${appId}`]: ["app.lock"] },
    },
  });
  expect(attempt.status(), "an admin scoped their way to an owner-only capability").toBe(403);
});

test("a malformed scope is refused at the edit rather than silently ignored", async () => {
  const { api: owner, workspaceId, appId } = await freshApp();

  for (const scopedCapabilities of [
    { everything: ["schema.edit"] },
    { "user:someone": ["schema.edit"] },
    { "app:": ["schema.edit"] },
  ]) {
    const attempt = await owner.post(`/api/workspaces/${workspaceId}/roles`, {
      data: { name: "Bad", baseRole: "member", capabilities: [], scopedCapabilities },
    });
    expect(
      attempt.status(),
      `${JSON.stringify(scopedCapabilities)} was accepted`,
    ).toBeGreaterThanOrEqual(400);
  }

  // And a well-formed one is not caught by the same net.
  const good = await owner.post(`/api/workspaces/${workspaceId}/roles`, {
    data: {
      name: "Good",
      baseRole: "member",
      capabilities: [],
      scopedCapabilities: { [`app:${appId}`]: ["schema.edit"] },
    },
  });
  expect(good.status(), await good.text()).toBe(201);
});

test("the scope picker lists the workspace's apps and tables", async () => {
  const { api: owner, workspaceId, appId, tableId } = await freshApp();
  await createField(owner, workspaceId, appId, tableId, "text", "A field");

  const res = await owner.get(`/api/workspaces/${workspaceId}/capability-scopes`);
  expect(res.ok(), await res.text()).toBeTruthy();
  const keys = ((await res.json()) as { key: string }[]).map((row) => row.key);

  expect(keys).toContain(`app:${appId}`);
  expect(keys).toContain(`type:${tableId}`);
  // Fields are not offered: a grant on a field is not a thing anybody asks
  // for, and a grant on its table already covers it.
  expect(keys.some((key) => key.startsWith("type:") && key !== `type:${tableId}`)).toBe(false);
});

test("a plain member is unaffected, and a scope never removes what a role already allows", async () => {
  const { api: owner, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(owner, workspaceId, appId, tableId, "text", "Title");
  const member = await addMember(owner, workspaceId, "member");
  const memberId = await idOf(owner, workspaceId, member.email);

  // A grant scoped to somewhere else must not narrow what the base role gives
  // everywhere — scoped grants add, they never subtract.
  await grantScopedRole(owner, workspaceId, memberId, "Elsewhere", {
    "app:app_does_not_exist": ["schema.edit"],
  });

  const created = await member.api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/entries`,
    { data: { typeId: tableId, data: { [title.id]: "still mine to create" } } },
  );
  expect(created.status(), await created.text()).toBe(201);
});
