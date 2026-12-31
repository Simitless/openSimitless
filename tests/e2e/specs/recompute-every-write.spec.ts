import { type APIRequestContext, request as pwRequest } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  API_BASE,
  createField,
  createTable,
  dataOf,
  entryPath,
  freshApp,
  oneEntryPath,
} from "./helpers";

/**
 * B163 — what a record says about other records is right whatever wrote them.
 *
 * An invoice's balance was worked out again when a payment was created or
 * edited in the app. A payment deleted, moved to another invoice, imported,
 * or sent by a webhook left the balance as it had been.
 */
async function invoicing() {
  const { api, workspaceId, appId, tableId: invoices } = await freshApp();
  const payments = (await createTable(api, workspaceId, appId)).id;
  const field = (table: string, kind: string, name: string, config = {}) =>
    createField(api, workspaceId, appId, table, kind, name, config).then(({ id }) => id);
  const number = await field(invoices, "text", "Number");
  const total = await field(invoices, "number", "Total");
  const invoice = await field(payments, "objectselect", "Invoice", { targetTypeId: invoices });
  const amount = await field(payments, "number", "Amount");
  const due = await field(invoices, "calculation", "Due", {
    formula: `{{${total}}} - sum(backlinks("${invoice}", "${amount}"))`,
  });
  const create = async (typeId: string, data: Record<string, unknown>) => {
    const made = await api.post(entryPath(workspaceId, appId), { data: { typeId, data } });
    expect(made.status(), await made.text()).toBe(201);
    return ((await made.json()) as { id: string }).id;
  };
  const first = await create(invoices, { [number]: "F-1", [total]: 1000 });
  const second = await create(invoices, { [number]: "F-2", [total]: 500 });
  // Worked out in the background after the write, hence the poll.
  const owes = async (id: string, expected: number, because: string) =>
    expect
      .poll(async () => dataOf(await one(api, workspaceId, appId, invoices, id))[due], {
        message: because,
        timeout: 10_000,
      })
      .toBe(expected);
  return { api, workspaceId, appId, payments, invoice, amount, create, first, second, owes };
}

async function one(
  api: APIRequestContext,
  workspaceId: string,
  appId: string,
  typeId: string,
  id: string,
) {
  const rows = (await (
    await api.get(`${entryPath(workspaceId, appId)}?typeId=${typeId}`)
  ).json()) as { id: string; data: Record<string, unknown> }[];
  return rows.find((row) => row.id === id)!;
}

test("a payment moved, then deleted, changes every invoice it touched", async () => {
  const t = await invoicing();
  const payment = await t.create(t.payments, { [t.invoice]: t.first, [t.amount]: 400 });
  await t.owes(t.first, 600, "created");

  const moved = await t.api.patch(oneEntryPath(t.workspaceId, t.appId, t.payments, payment), {
    data: { data: { [t.invoice]: t.second } },
  });
  expect(moved.status(), await moved.text()).toBe(200);
  await t.owes(t.second, 100, "moved to");
  await t.owes(t.first, 1000, "moved from");

  const gone = await t.api.delete(oneEntryPath(t.workspaceId, t.appId, t.payments, payment));
  expect(gone.status()).toBe(204);
  await t.owes(t.second, 500, "deleted");
});

test("payments edited and deleted in bulk change the invoice", async () => {
  const t = await invoicing();
  const ids = [
    await t.create(t.payments, { [t.invoice]: t.first, [t.amount]: 100 }),
    await t.create(t.payments, { [t.invoice]: t.first, [t.amount]: 100 }),
  ];
  await t.owes(t.first, 800, "created");
  const edited = await t.api.post(`${entryPath(t.workspaceId, t.appId)}/bulk-update`, {
    data: { typeId: t.payments, ids, data: { [t.amount]: 250 } },
  });
  expect(edited.ok(), await edited.text()).toBeTruthy();
  await t.owes(t.first, 500, "edited in bulk");
  const gone = await t.api.post(`${entryPath(t.workspaceId, t.appId)}/bulk-delete`, {
    data: { typeId: t.payments, ids },
  });
  expect(gone.ok(), await gone.text()).toBeTruthy();
  await t.owes(t.first, 1000, "deleted in bulk");
});

test("a payment that arrives by webhook changes the invoice", async () => {
  const t = await invoicing();
  const minted = await t.api.post(
    `/api/workspaces/${t.workspaceId}/applications/${t.appId}/types/${t.payments}/inbound-hook`,
    { data: { map: { invoice: t.invoice, amount: t.amount } } },
  );
  expect(minted.status(), await minted.text()).toBe(201);
  const { url } = (await minted.json()) as { url: string };
  const external = await pwRequest.newContext({ baseURL: API_BASE });
  const sent = await external.post(url, { data: { invoice: t.first, amount: 300 } });
  expect(sent.status(), await sent.text()).toBe(201);
  await t.owes(t.first, 700, "webhook");
});

test("a record measured against a total it belongs to is right from its first save", async () => {
  const { api, workspaceId, appId, tableId: tenders } = await freshApp();
  const quotes = (await createTable(api, workspaceId, appId)).id;
  await createField(api, workspaceId, appId, tenders, "text", "Client");
  const field = (table: string, kind: string, name: string, config = {}) =>
    createField(api, workspaceId, appId, table, kind, name, config).then(({ id }) => id);
  const tender = await field(quotes, "objectselect", "Tender", { targetTypeId: tenders });
  const price = await field(quotes, "number", "Price");
  const best = await field(tenders, "calculation", "Best", {
    formula: `min(compact(backlinks("${tender}", "${price}")))`,
  });
  const gap = await field(quotes, "calculation", "Gap", {
    formula: `{{${price}}} - ref("${tender}", "${best}")`,
  });
  const create = async (typeId: string, data: Record<string, unknown>) => {
    const made = await api.post(entryPath(workspaceId, appId), { data: { typeId, data } });
    expect(made.status(), await made.text()).toBe(201);
    return ((await made.json()) as { id: string }).id;
  };
  const request = await create(tenders, {});
  const gapOf = async (id: string) => dataOf(await one(api, workspaceId, appId, quotes, id))[gap];
  const first = await create(quotes, { [tender]: request, [price]: 1790 });
  await expect.poll(() => gapOf(first), { timeout: 10_000 }).toBe(0);
  const second = await create(quotes, { [tender]: request, [price]: 1772 });
  await expect.poll(() => gapOf(second), { timeout: 10_000 }).toBe(0);
  await expect.poll(() => gapOf(first), { timeout: 10_000 }).toBe(18);
});
