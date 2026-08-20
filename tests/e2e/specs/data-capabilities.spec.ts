import { expect, test } from "@playwright/test";
import { addMember, createField, entryPath, freshApp, oneEntryPath } from "./helpers";

/**
 * "A viewer who may also edit invoices" — the thing custom roles promised and
 * did not do.
 *
 * M56 sells a custom role as a base role plus **additive** capabilities, and
 * the screen offers `data.edit` as a tick. Two separate things stopped it
 * working. No route consulted the capability at all; and before any route
 * could, `requireWorkspaceMember` refused every non-GET from a below-member
 * role outright. So an admin could tick "Edit records" for a viewer-based
 * role, be told it was granted, and watch every write come back 403.
 *
 * The deferral added with the guards is deliberately narrow — a route must
 * DECLARE the capability it needs, and the member must hold it — so a grant
 * of `data.edit` buys record edits and nothing else. These specs assert both
 * halves: that the grant now works, and that it stays inside its lane.
 */

/** The invitee's user id, which the members list is the only way to learn. */
async function userIdOf(
  owner: Parameters<typeof createField>[0],
  workspaceId: string,
  email: string,
): Promise<string> {
  const response = await owner.get(`/api/workspaces/${workspaceId}/members`);
  expect(response.ok(), await response.text()).toBeTruthy();
  const members = (await response.json()) as { userId: string; email: string }[];
  const found = members.find((member) => member.email === email);
  expect(found, `no member with email ${email}`).toBeTruthy();
  return (found as { userId: string }).userId;
}

/** Create a viewer-based custom role with these grants, and assign it. */
async function grantTo(
  owner: Parameters<typeof createField>[0],
  workspaceId: string,
  email: string,
  capabilities: string[],
): Promise<void> {
  const role = await owner.post(`/api/workspaces/${workspaceId}/roles`, {
    data: { name: `Reviewer ${Date.now()}`, baseRole: "viewer", capabilities },
  });
  expect(role.ok(), await role.text()).toBeTruthy();
  const { id: customRoleId } = (await role.json()) as { id: string };
  const userId = await userIdOf(owner, workspaceId, email);
  const assigned = await owner.patch(
    `/api/workspaces/${workspaceId}/members/${userId}/custom-role`,
    { data: { customRoleId } },
  );
  expect(assigned.ok(), await assigned.text()).toBeTruthy();
}

test("a viewer granted data.edit may edit records — and still only edit them", async () => {
  const { api: owner, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(owner, workspaceId, appId, tableId, "text", "Name");
  const created = await owner.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name.id]: "before" } },
  });
  const { id: entryId } = (await created.json()) as { id: string };

  const reviewer = await addMember(owner, workspaceId, "viewer");

  // Baseline: a plain viewer is refused, which is the behaviour that must not
  // change for anybody who was not granted anything.
  const beforeGrant = await reviewer.api.patch(oneEntryPath(workspaceId, appId, tableId, entryId), {
    data: { data: { [name.id]: "nope" } },
  });
  expect(beforeGrant.status(), "an ungranted viewer must stay read-only").toBe(403);

  await grantTo(owner, workspaceId, reviewer.email, ["data.edit"]);

  const edited = await reviewer.api.patch(oneEntryPath(workspaceId, appId, tableId, entryId), {
    data: { data: { [name.id]: "after" } },
  });
  expect(edited.ok(), `the granted capability did nothing: ${await edited.text()}`).toBeTruthy();

  // The grant is for editing. Creating and deleting are different ticks, and
  // a grant that leaked into them would be a wider role than the admin chose.
  const creating = await reviewer.api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name.id]: "new" } },
  });
  expect(creating.status(), "data.edit must not confer data.create").toBe(403);

  const deleting = await reviewer.api.delete(oneEntryPath(workspaceId, appId, tableId, entryId));
  expect(deleting.status(), "data.edit must not confer data.delete").toBe(403);
});

test("a granted write capability cannot be spent on a route that never declared one", async () => {
  // The containment that makes the deferral safe: the read-only rule stands
  // down only for a route that names the capability it needs. Renaming a
  // workspace names none, so it stays refused — otherwise one data grant
  // would quietly unlock every mutating route in the product.
  const { api: owner, workspaceId } = await freshApp();
  const reviewer = await addMember(owner, workspaceId, "viewer");
  await grantTo(owner, workspaceId, reviewer.email, ["data.edit", "data.create", "data.delete"]);

  const renamed = await reviewer.api.patch(`/api/workspaces/${workspaceId}`, {
    data: { name: "Mine now" },
  });
  expect(renamed.status(), "a data grant reached workspace settings").toBe(403);
});

test("the built-in roles are exactly where they were", async () => {
  // The guards reproduce today's floors: MEMBER holds all four write
  // capabilities, so nothing a member could do yesterday is refused now.
  const { api: owner, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(owner, workspaceId, appId, tableId, "text", "Name");
  const member = await addMember(owner, workspaceId, "member");

  const created = await member.api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name.id]: "mine" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id: entryId } = (await created.json()) as { id: string };

  const edited = await member.api.patch(oneEntryPath(workspaceId, appId, tableId, entryId), {
    data: { data: { [name.id]: "edited" } },
  });
  expect(edited.ok(), await edited.text()).toBeTruthy();

  const deleted = await member.api.delete(oneEntryPath(workspaceId, appId, tableId, entryId));
  expect(deleted.ok(), await deleted.text()).toBeTruthy();
});
