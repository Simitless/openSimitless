import { expect, request as pwRequest, test } from "@playwright/test";
import { API_BASE, createField, entryPath, freshApp } from "./helpers";

/**
 * A public perspective link is the widest read surface the platform has: no
 * session, no membership, anyone with the URL. Every other read path resolves
 * the field ACL through `entryReadAccess`/`scrubEntryData`; this one assembled
 * its response by hand.
 *
 * So the question is whether an admin-only column reaches an anonymous
 * visitor — both its values and the fact that it exists.
 */
test("a public perspective link honours the field ACL", async () => {
  const { api: owner, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(owner, workspaceId, appId, tableId, "text", "Title");
  const secret = await createField(owner, workspaceId, appId, tableId, "text", "Salary", {
    acl: { read: "admin" },
  });
  await owner.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [title.id]: "Visible", [secret.id]: "TOP-SECRET" } },
  });

  const perspective = await owner.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives`,
    { data: { name: "Shared", typeId: tableId, viewKind: "table", config: {} } },
  );
  expect(perspective.ok(), await perspective.text()).toBeTruthy();
  const { id: perspectiveId } = (await perspective.json()) as { id: string };

  const shared = await owner.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives/${perspectiveId}/share`,
  );
  expect(shared.ok(), await shared.text()).toBeTruthy();
  const { token } = (await shared.json()) as { token: string };

  // A visitor with no session at all.
  const anonymous = await pwRequest.newContext({ baseURL: API_BASE });
  const page = await anonymous.get(`/api/public/p/${token}`);
  expect(page.ok(), await page.text()).toBeTruthy();
  const body = await page.text();

  expect(body, "the shared page must still carry the readable column").toContain("Visible");
  expect(body, "an admin-only value must not reach an anonymous visitor").not.toContain(
    "TOP-SECRET",
  );
  expect(body, "nor should the admin-only column even be listed").not.toContain(secret.id);
});

/**
 * The same surface, one level of indirection out. A reference field shows a
 * *label* for the row it points at, computed from the referenced type's own
 * display field. The members' path scrubs the referenced row before computing
 * that label; the public path assembled it separately.
 */
test("a public link does not leak a referenced row's hidden label", async () => {
  const { api: owner, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(owner, workspaceId, appId, tableId, "text", "Title");

  // A second table whose only labelling column is admin-only.
  const other = await owner.post(`/api/workspaces/${workspaceId}/applications/${appId}/types`, {
    data: { kind: "object", name: "People" },
  });
  const otherId = ((await other.json()) as { id: string }).id;
  const codename = await createField(owner, workspaceId, appId, otherId, "text", "Codename", {
    acl: { read: "admin" },
  });
  const person = await owner.post(entryPath(workspaceId, appId), {
    data: { typeId: otherId, data: { [codename.id]: "AGENT-X" } },
  });
  const personId = ((await person.json()) as { id: string }).id;

  const link = await createField(owner, workspaceId, appId, tableId, "objectselect", "Owner", {
    targetTypeId: otherId,
  });
  await owner.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [title.id]: "Visible", [link.id]: personId } },
  });

  const perspective = await owner.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives`,
    { data: { name: "Shared2", typeId: tableId, viewKind: "table", config: {} } },
  );
  const { id: perspectiveId } = (await perspective.json()) as { id: string };
  const shared = await owner.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives/${perspectiveId}/share`,
  );
  const { token } = (await shared.json()) as { token: string };

  const anonymous = await pwRequest.newContext({ baseURL: API_BASE });
  const page = await anonymous.get(`/api/public/p/${token}`);
  expect(page.ok(), await page.text()).toBeTruthy();
  expect(await page.text(), "a label built from an admin-only column must not leak").not.toContain(
    "AGENT-X",
  );
});
