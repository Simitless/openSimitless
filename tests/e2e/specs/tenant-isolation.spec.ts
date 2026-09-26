import { expect, test } from "./fixtures";
import {
  addMember,
  createApp,
  createField,
  createTable,
  entryPath,
  freshApp,
  oneEntryPath,
} from "./helpers";

/**
 * The ids in an app-scoped path have to agree with each other: the workspace
 * with the app, the app with the table. Each test here names a real id in the
 * wrong place and expects the platform to notice — every one of them used to
 * be answered as if the ids belonged together.
 */

const appPath = (workspaceId: string, appId: string) =>
  `/api/workspaces/${workspaceId}/applications/${appId}`;

test("a restricted app's records are not reachable through another app's path", async () => {
  const { api: owner, workspaceId, appId: openAppId } = await freshApp();
  const member = await addMember(owner, workspaceId, "member");

  const restricted = await createApp(owner, workspaceId);
  const table = await createTable(owner, workspaceId, restricted.id);
  const name = await createField(owner, workspaceId, restricted.id, table.id, "text", "Name");
  const created = await owner.post(entryPath(workspaceId, restricted.id), {
    data: { typeId: table.id, data: { [name.id]: "secret" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const entryId = ((await created.json()) as { id: string }).id;
  await owner.patch(appPath(workspaceId, restricted.id), { data: { restrictedTo: [] } });

  // Through its own path the member is refused, as before.
  const direct = await member.api.get(oneEntryPath(workspaceId, restricted.id, table.id, entryId));
  expect(direct.status()).toBe(403);

  // Through the app they may open, naming the restricted app's table.
  const read = await member.api.get(oneEntryPath(workspaceId, openAppId, table.id, entryId));
  expect(read.status()).toBe(404);
  const edit = await member.api.patch(oneEntryPath(workspaceId, openAppId, table.id, entryId), {
    data: { data: { [name.id]: "changed" } },
  });
  expect(edit.status()).toBe(404);
  const remove = await member.api.delete(oneEntryPath(workspaceId, openAppId, table.id, entryId));
  expect(remove.status()).toBe(404);
  const create = await member.api.post(entryPath(workspaceId, openAppId), {
    data: { typeId: table.id, data: { [name.id]: "planted" } },
  });
  expect(create.status()).toBe(404);
  // History carries no table in its path; it is scoped to the app instead.
  const history = await member.api.get(`${entryPath(workspaceId, openAppId)}/${entryId}/history`);
  expect(history.ok()).toBeTruthy();
  expect(await history.json()).toEqual([]);

  // And the owner's record is untouched.
  const after = await owner.get(oneEntryPath(workspaceId, restricted.id, table.id, entryId));
  expect(JSON.stringify(await after.json())).toContain("secret");
});

test("another workspace's app id is a 404, and does not open the app to its own members", async () => {
  const victim = await freshApp();
  const member = await addMember(victim.api, victim.workspaceId, "member");
  await victim.api.patch(appPath(victim.workspaceId, victim.appId), {
    data: { restrictedTo: [] },
  });
  const outsider = await freshApp();

  // The outsider owns their own workspace, and names the victim's app in it.
  const probe = await outsider.api.get(`${appPath(outsider.workspaceId, victim.appId)}/types`);
  expect(probe.status()).toBe(404);

  // That lookup used to cache "unrestricted" under the bare app id.
  const after = await member.api.get(`${appPath(victim.workspaceId, victim.appId)}/types`);
  expect(after.status()).toBe(403);
});

test("an admin elsewhere cannot read or unpublish a marketplace listing", async () => {
  const publisher = await freshApp();
  const published = await publisher.api.post(
    `${appPath(publisher.workspaceId, publisher.appId)}/marketplace/publish`,
    { data: { title: "Isolation check", description: "", category: "other" } },
  );
  expect(published.ok(), await published.text()).toBeTruthy();

  const other = await freshApp();
  const listing = `${appPath(other.workspaceId, publisher.appId)}/marketplace/listing`;
  expect([403, 404]).toContain((await other.api.get(listing)).status());
  expect([403, 404]).toContain((await other.api.delete(listing)).status());

  const still = await publisher.api.get(
    `${appPath(publisher.workspaceId, publisher.appId)}/marketplace/listing`,
  );
  expect(((await still.json()) as { published: boolean }).published).toBe(true);
});

test("table secrets reach only schema editors, and never leave in a listing", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const field = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const tablePath = `${appPath(workspaceId, appId)}/types/${tableId}`;
  const link = (await (await api.post(`${tablePath}/create-link`, { data: {} })).json()) as {
    secret: string;
  };
  const hook = (await (
    await api.post(`${tablePath}/inbound-hook`, { data: { map: { name: field.id } } })
  ).json()) as { secret: string };

  const viewer = await addMember(api, workspaceId, "viewer");
  const seen = JSON.stringify(
    await (await viewer.api.get(`${appPath(workspaceId, appId)}/types`)).json(),
  );
  expect(seen).not.toContain(link.secret);
  expect(seen).not.toContain(hook.secret);
  const own = JSON.stringify(await (await api.get(`${appPath(workspaceId, appId)}/types`)).json());
  expect(own).toContain(link.secret);
  expect(own).toContain(hook.secret);

  await api.post(`${appPath(workspaceId, appId)}/marketplace/publish`, {
    data: { title: "Secrets check", description: "", category: "other" },
  });
  const { id: listingId } = (await (
    await api.get(`${appPath(workspaceId, appId)}/marketplace/listing`)
  ).json()) as { id: string };
  const buyer = await freshApp();
  const installed = await buyer.api.post(
    `/api/workspaces/${buyer.workspaceId}/marketplace/listings/${listingId}/install`,
    { data: {} },
  );
  expect(installed.ok(), await installed.text()).toBeTruthy();
  const { id: installedId } = (await installed.json()) as { id: string };
  const bought = JSON.stringify(
    await (await buyer.api.get(`${appPath(buyer.workspaceId, installedId)}/types`)).json(),
  );
  expect(bought).not.toContain(link.secret);
  expect(bought).not.toContain(hook.secret);
});
