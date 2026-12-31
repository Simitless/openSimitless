import { expect, test } from "./fixtures";
import {
  addMember,
  createField,
  createTable,
  dataOf,
  entryPath,
  freshApp,
  sentSubjects,
} from "./helpers";

/**
 * B165 — the actions on a selection keep to what the person may see and change.
 *
 * Each of these takes a list of ids in its body, so "the table did not show
 * them those rows" is no protection: the route has to ask.
 */
async function guarded(config: Record<string, unknown>) {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const mail = await createField(api, workspaceId, appId, tableId, "email", "Email");
  const make = async (by: typeof api, value: string) => {
    const made = await by.post(entryPath(workspaceId, appId), {
      data: {
        typeId: tableId,
        data: { [name.id]: value, [mail.id]: `${value.toLowerCase()}@example.test` },
      },
    });
    expect(made.status(), await made.text()).toBe(201);
    return ((await made.json()) as { id: string }).id;
  };
  const theirs = await make(api, "Owner");
  const member = (await addMember(api, workspaceId, "member")).api;
  const own = await make(member, "Member");
  const patched = await api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}`,
    { data: { config } },
  );
  expect(patched.ok(), await patched.text()).toBeTruthy();
  const base = entryPath(workspaceId, appId);
  const names = async () =>
    (
      (await (await api.get(`${base}?typeId=${tableId}`)).json()) as {
        data: Record<string, unknown>;
      }[]
    )
      .map((row) => dataOf(row)[name.id])
      .sort();
  const actions = {
    update: (ids: string[]) =>
      member.post(`${base}/bulk-update`, {
        data: { typeId: tableId, ids, data: { [name.id]: "Changed" } },
      }),
    remove: (ids: string[]) =>
      member.post(`${base}/bulk-delete`, { data: { typeId: tableId, ids } }),
    email: (ids: string[]) =>
      member.post(`${base}/email`, {
        data: { typeId: tableId, ids, emailFieldId: mail.id, subject: "Hi", body: "Hello" },
      }),
  };
  return { api, member, workspaceId, appId, tableId, base, name, theirs, own, names, ...actions };
}

test("own records only: a selection reaches no further than its own", async () => {
  const t = await guarded({ rowLevel: { read: true, write: true } });
  const both = [t.theirs, t.own];

  expect(await (await t.email(both)).json()).toMatchObject({ sent: 1 });
  expect(await (await t.update(both)).json()).toMatchObject({ updated: 1 });
  expect(await t.names()).toEqual(["Changed", "Owner"]);
  expect(await (await t.remove(both)).json()).toEqual({ deleted: 1 });
  expect(await t.names()).toEqual(["Owner"]);
});

test("a table the role may not write refuses the whole selection", async () => {
  const t = await guarded({ acl: { write: "admin" } });
  expect((await t.update([t.own])).status()).toBe(403);
  expect((await t.remove([t.own])).status()).toBe(403);
  expect(await t.names()).toEqual(["Member", "Owner"]);
});

test("a table the role may not read sends no email about it", async () => {
  const t = await guarded({ acl: { read: "admin" } });
  expect((await t.email([t.own])).status()).toBe(403);
});

test("a field the role may not see is not written into the email", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const mail = await createField(api, workspaceId, appId, tableId, "email", "Email");
  const secret = await createField(api, workspaceId, appId, tableId, "text", "Secret", {
    acl: { read: "admin" },
  });
  const base = entryPath(workspaceId, appId);
  const made = await api.post(base, {
    data: {
      typeId: tableId,
      data: { [mail.id]: "someone@example.test", [secret.id]: "hush-hush" },
    },
  });
  const { id } = (await made.json()) as { id: string };
  const member = await addMember(api, workspaceId, "member");
  const subject = `Subject-${Date.now()} {{${secret.id}}}`;
  const sent = await member.api.post(`${base}/email`, {
    data: { typeId: tableId, ids: [id], emailFieldId: mail.id, subject, body: "Hello" },
  });
  expect(await sent.json()).toMatchObject({ sent: 1 });
  await expect
    .poll(() => sentSubjects(subject.split(" ")[0]!), { timeout: 5_000 })
    .toEqual([subject.split(" ")[0]]);
});

/**
 * The same questions, on the routes that reach a record some other way. Found
 * by reading them for the gap above.
 */
test("a record's history and its restore ask what the record would", async () => {
  const t = await guarded({ rowLevel: { read: true, write: true } });
  const edit = async (by: typeof t.api, id: string) => {
    const saved = await by.patch(`${t.base}/${id}?typeId=${t.tableId}`, {
      data: { data: { [t.name.id]: "Edited" } },
    });
    expect(saved.ok(), await saved.text()).toBeTruthy();
  };
  await edit(t.api, t.theirs);
  await edit(t.member, t.own);
  const historyOf = (by: typeof t.api, id: string) => by.get(`${t.base}/${id}/history`);
  const snapshots = (await (await historyOf(t.api, t.theirs)).json()) as { id: string }[];
  expect(snapshots.length).toBeGreaterThan(0);

  expect((await historyOf(t.member, t.theirs)).status()).toBe(403);
  expect((await historyOf(t.member, t.own)).status()).toBe(200);
  const restored = await t.member.post(`${t.base}/${t.theirs}/restore/${snapshots[0]!.id}`);
  expect(restored.status()).toBe(403);
  expect(await t.names()).toEqual(["Edited", "Edited"]);
});

test("a file cannot be imported where a record could not be added", async () => {
  const t = await guarded({ acl: { write: "admin" } });
  const refused = await t.member.post(
    `/api/workspaces/${t.workspaceId}/applications/${t.appId}/import`,
    { data: { typeId: t.tableId, columns: [t.name.id], rows: [["Slipped in"]] } },
  );
  expect(refused.status(), await refused.text()).toBe(403);
  expect(await t.names()).toEqual(["Member", "Owner"]);
});

test("what refers to a record is listed only as far as the reader may see it", async () => {
  const t = await guarded({});
  const { api, workspaceId, appId, base } = t;
  const notes = (await createTable(api, workspaceId, appId)).id;
  const text = await createField(api, workspaceId, appId, notes, "text", "Text");
  const about = await createField(api, workspaceId, appId, notes, "objectselect", "About", {
    targetTypeId: t.tableId,
  });
  const made = await api.post(base, {
    data: { typeId: notes, data: { [text.id]: "Confidential", [about.id]: t.own } },
  });
  expect(made.status(), await made.text()).toBe(201);
  const backlinks = async (by: typeof api) =>
    await (await by.get(`${base}/${t.own}/backlinks?typeId=${t.tableId}`)).text();
  expect(await backlinks(t.member)).toContain("Confidential");

  for (const config of [{ acl: { read: "admin" } }, { rowLevel: { read: true } }]) {
    await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}/types/${notes}`, {
      data: { config },
    });
    expect(await backlinks(t.member)).not.toContain("Confidential");
    expect(await backlinks(api)).toContain("Confidential");
  }
});
