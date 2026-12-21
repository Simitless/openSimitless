import { type APIRequestContext, expect, request as pwRequest, test } from "./fixtures";
import { API_BASE, createField, dataOf, entryPath, freshApp, markEmailVerified } from "./helpers";

/**
 * B154 — the record writers that are not a person in the app or an
 * automation (B153), and what each leaves in a record's history.
 *
 * A customer's create and edit in the portal are a signed-in person's, and
 * write the rows a member's do. An inbound webhook and a public create link
 * write rows under a fixed tag,
 * since neither has a row of its own to name; a kind conversion writes the
 * record as it was before, like every other "updated" row; a CSV import
 * writes no history and says so once, in the activity log. Connector syncs
 * are proven against the database (`sync.db.test.ts`): their source would
 * have to be on loopback here, which the connector refuses.
 */

type Row = {
  id: string;
  action: string;
  changedByKind: string;
  changedByLabel: string;
  viaDomain: string | null;
  data: Record<string, unknown>;
};

const historyOf = async (
  api: APIRequestContext,
  workspaceId: string,
  appId: string,
  entryId: string,
) =>
  (await (
    await api.get(`/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}/history`)
  ).json()) as Row[];

/** Rows are written after the response, so wait for as many as expected. */
async function settledHistory(
  api: APIRequestContext,
  workspaceId: string,
  appId: string,
  entryId: string,
  count: number,
): Promise<Row[]> {
  await expect
    .poll(async () => (await historyOf(api, workspaceId, appId, entryId)).length, {
      timeout: 15_000,
    })
    .toBe(count);
  return historyOf(api, workspaceId, appId, entryId);
}

const onlyEntryId = async (
  api: APIRequestContext,
  workspaceId: string,
  appId: string,
  tableId: string,
) => {
  const rows = (await (
    await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`)
  ).json()) as { id: string }[];
  expect(rows).toHaveLength(1);
  return rows[0]!.id;
};

test("an inbound webhook's create and update are in the history, under the webhook", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const email = await createField(api, workspaceId, appId, tableId, "email", "Email");
  const plan = await createField(api, workspaceId, appId, tableId, "text", "Plan");
  const minted = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}/inbound-hook`,
    { data: { map: { email: email.id, plan: plan.id }, matchFieldId: email.id } },
  );
  expect(minted.status(), await minted.text()).toBe(201);
  const { url } = (await minted.json()) as { url: string };
  const external = await pwRequest.newContext({ baseURL: API_BASE });

  expect(
    (await external.post(url, { data: { email: "ada@example.com", plan: "pro" } })).status(),
  ).toBe(201);
  expect(
    (await external.post(url, { data: { email: "ada@example.com", plan: "enterprise" } })).status(),
  ).toBe(200);

  const entryId = await onlyEntryId(api, workspaceId, appId, tableId);
  const rows = await settledHistory(api, workspaceId, appId, entryId, 2);
  for (const row of rows) {
    expect(row).toMatchObject({ changedByKind: "webhook", viaDomain: null });
  }
  const updated = rows.find((row) => row.action === "updated");
  // The values before the delivery changed them: restoring this row undoes it.
  expect(updated?.data[plan.id]).toBe("pro");
  expect(rows.find((row) => row.action === "created")?.data[plan.id]).toBe("pro");
});

test("a record made through a public create link is in the history as the form's", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const link = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}/create-link`,
  );
  expect(link.ok(), await link.text()).toBeTruthy();
  const { secret } = (await link.json()) as { secret: string };

  const visitor = await pwRequest.newContext({ baseURL: API_BASE });
  const sent = await visitor.post(`/api/create-link/${workspaceId}/${secret}`, {
    data: { data: { [name.id]: "Grace" } },
  });
  expect(sent.status(), await sent.text()).toBe(201);

  const entryId = await onlyEntryId(api, workspaceId, appId, tableId);
  const [row] = await settledHistory(api, workspaceId, appId, entryId, 1);
  expect(row).toMatchObject({ action: "created", changedByKind: "form", viaDomain: null });
  expect(row!.data[name.id]).toBe("Grace");
});

test("converting a field's kind keeps the value it replaced in the history", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const amount = await createField(api, workspaceId, appId, tableId, "text", "Amount");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [amount.id]: "not a number" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id: entryId } = (await created.json()) as { id: string };
  await settledHistory(api, workspaceId, appId, entryId, 1);

  const converted = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${amount.id}/convert`,
    { data: { kind: "number" } },
  );
  expect(converted.ok(), await converted.text()).toBeTruthy();

  // The conversion dropped the value it could not read. Its history row is
  // what is left of it, so it has to hold the value, not the empty result.
  const rows = await settledHistory(api, workspaceId, appId, entryId, 2);
  const conversion = rows.find((row) => row.action === "updated");
  expect(conversion).toMatchObject({ changedByKind: "person" });
  expect(conversion?.data[amount.id]).toBe("not a number");
  const now = (await (
    await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`)
  ).json()) as { data: Record<string, unknown> }[];
  expect(dataOf(now[0]!)[amount.id]).toBeUndefined();
});

test("a CSV import writes one activity entry rather than a history row per record", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const imported = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/import`, {
    data: { typeId: tableId, columns: [name.id], rows: [["Ada"], ["Grace"]] },
  });
  expect(imported.ok(), await imported.text()).toBeTruthy();
  expect(await imported.json()).toMatchObject({ imported: 2, failed: 0 });

  type Activity = { kind: string; workspaceId: string | null; detail: Record<string, unknown> };
  await expect
    .poll(async () => {
      const rows = (await (await api.get("/api/me/activity")).json()) as Activity[];
      return rows.find((row) => row.kind === "entries.imported" && row.workspaceId === workspaceId)
        ?.detail;
    })
    .toMatchObject({ appId, typeId: tableId, imported: 2, failed: 0 });
});

test("a customer's create and edit in the portal are in the history under their name", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const note = await createField(api, workspaceId, appId, tableId, "text", "Note");
  for (const [path, config] of [
    [`/api/workspaces/${workspaceId}/applications/${appId}`, { portalSignup: true }],
    [`/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}`, { portal: true }],
  ] as const) {
    const set = await api.patch(path, { data: { config } });
    expect(set.ok(), await set.text()).toBeTruthy();
  }

  const portal = `/api/portal/${workspaceId}/${appId}`;
  const customer = await pwRequest.newContext({
    baseURL: API_BASE,
    extraHTTPHeaders: { Origin: "http://localhost:5173" },
  });
  const email = `portal-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const signedUp = await customer.post(`${portal}/signup`, {
    data: { name: "Customer Carol", email, password: "a-strong-password-1" },
  });
  expect(signedUp.status(), await signedUp.text()).toBe(201);
  await markEmailVerified(email);

  const created = await customer.post(`${portal}/entries`, {
    data: { typeId: tableId, data: { [note.id]: "first" } },
  });
  expect(created.status(), await created.text()).toBe(201);
  const { id: entryId } = (await created.json()) as { id: string };
  const edited = await customer.patch(`${portal}/entries/${entryId}?typeId=${tableId}`, {
    data: { data: { [note.id]: "second" } },
  });
  expect(edited.status(), await edited.text()).toBe(200);

  const rows = await settledHistory(api, workspaceId, appId, entryId, 2);
  for (const row of rows) {
    expect(row).toMatchObject({ changedByKind: "person", changedByLabel: "Customer Carol" });
  }
  expect(rows.find((row) => row.action === "created")?.data[note.id]).toBe("first");
  expect(rows.find((row) => row.action === "updated")?.data[note.id]).toBe("first");
});
