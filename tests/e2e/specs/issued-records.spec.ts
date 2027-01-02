import type { APIRequestContext } from "@playwright/test";
import { expect, test } from "./fixtures";
import { createField, createTable, dataOf, entryPath, freshApp, oneEntryPath } from "./helpers";

/**
 * B179 — records that are issued: numbered without a gap, and fixed. The
 * arithmetic is unit tested; what is checked here is that no door into a
 * record is left open once it is issued.
 */
const LINES = {
  rows: [
    { label: "Two days of work", quantity: 2, price: 650, rate: 20 },
    { label: "A book", quantity: 1, price: 10, rate: 5.5 },
  ],
};

const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

async function invoicing() {
  const app = await freshApp();
  const { api, workspaceId, appId } = app;
  const invoices = await createTable(api, workspaceId, appId, "Invoices");
  const field = (kind: string, name: string, config = {}, table = invoices.id) =>
    createField(api, workspaceId, appId, table, kind, name, config);
  const number = await field("text", "Number");
  const date = await field("date", "Date");
  const customer = await field("text", "Customer");
  const lines = await field("lines", "Lines", { currency: "EUR" });
  const note = await field("text", "Note");
  const total = await field("calculation", "Total", {
    formula: `getfield({{${lines.id}}}, "total")`,
  });
  const types = `/api/workspaces/${workspaceId}/applications/${appId}/types`;
  const rule = await api.patch(`${types}/${invoices.id}`, {
    data: {
      config: {
        issuing: {
          numberFieldId: number.id,
          dateFieldId: date.id,
          prefix: "F{year}-",
          open: [note.id],
        },
      },
    },
  });
  expect(rule.status(), await rule.text()).toBe(200);
  const base = entryPath(workspaceId, appId);
  const one = (id: string, tail = "") =>
    oneEntryPath(workspaceId, appId, invoices.id, id).replace("?", `${tail}?`);
  const add = async (data: Record<string, unknown>) => {
    const made = await api.post(base, { data: { typeId: invoices.id, data } });
    expect(made.status(), await made.text()).toBe(201);
    return ((await made.json()) as { id: string }).id;
  };
  const issue = (id: string) => api.post(one(id, "/issue"));
  const read = async (id: string) => {
    const body = (await (await api.get(one(id))).json()) as { entry?: never };
    return dataOf((body.entry ?? body) as { data: Record<string, unknown> });
  };
  return {
    ...app,
    invoices,
    types,
    base,
    one,
    add,
    issue,
    read,
    f: { number, date, customer, lines, note, total },
  };
}

const errorOf = async (response: Awaited<ReturnType<APIRequestContext["get"]>>) =>
  JSON.stringify(await response.json());

test("issued records follow each other, and are fixed from then on", async () => {
  const { api, invoices, types, base, one, add, issue, read, f } = await invoicing();
  const year = new Date().getUTCFullYear();

  // Ten at once: ten numbers, one after the other, none twice and none missing.
  const drafts = await Promise.all(
    Array.from({ length: 10 }, (_, n) =>
      add({ [f.customer.id]: `Customer ${n}`, [f.lines.id]: LINES }),
    ),
  );
  const answers = await Promise.all(drafts.map(issue));
  for (const answer of answers) expect(answer.status(), await answer.text()).toBe(200);
  const numbers = await Promise.all(drafts.map(async (id) => (await read(id))[f.number.id]));
  expect([...numbers].sort()).toEqual(
    Array.from({ length: 10 }, (_, n) => `F${year}-${String(n + 1).padStart(4, "0")}`),
  );

  const [issued] = drafts as [string, ...string[]];
  const before = await read(issued);
  expect(before[f.total.id]).toBe(1570.55);
  expect(before[f.date.id]).toBeTruthy();

  const change = (id: string, data: Record<string, unknown>) =>
    api.patch(one(id), { data: { data } });
  const refused = await change(issued, { [f.customer.id]: "Somebody else" });
  expect(refused.status()).toBe(422);
  expect(await errorOf(refused)).toContain("is issued");
  expect((await change(issued, { [f.lines.id]: { rows: [] } })).status()).toBe(422);
  expect((await change(issued, { [f.number.id]: null })).status()).toBe(422);
  expect((await change(issued, { [f.note.id]: "Paid in cash" })).status()).toBe(200);
  expect((await api.delete(one(issued))).ok()).toBe(false);
  expect((await issue(issued)).status()).toBe(422);
  expect(await read(issued)).toEqual({ ...before, [f.note.id]: "Paid in cash" });

  // A new formula works out the drafts and leaves the issued ones.
  const draft = await add({ [f.customer.id]: "Later", [f.lines.id]: LINES });
  const formula = await api.patch(`${types}/${f.total.id}`, {
    data: { config: { formula: `getfield({{${f.lines.id}}}, "net")` } },
  });
  expect(formula.ok(), await formula.text()).toBe(true);
  expect((await api.post(`${types}/${invoices.id}/recalculate`)).ok()).toBe(true);
  expect((await read(draft))[f.total.id]).toBe(1310);
  expect((await read(issued))[f.total.id]).toBe(1570.55);

  // Neither the field nor the table can be taken from under them.
  for (const id of [f.lines.id, invoices.id])
    expect((await api.delete(`${types}/${id}`)).status()).toBe(409);

  // A number is given and not typed.
  const typed = await api.post(base, {
    data: { typeId: invoices.id, data: { [f.number.id]: `F${year}-0500` } },
  });
  expect(typed.status()).toBe(422);
});

test("a date goes neither ahead of today nor behind the last one", async () => {
  const { add, issue, read, f } = await invoicing();
  const early = await issue(await add({ [f.date.id]: day(3) }));
  expect(early.status()).toBe(422);
  expect(await errorOf(early)).toContain("that day has not come");
  expect((await issue(await add({}))).status()).toBe(200);
  const late = await issue(await add({ [f.date.id]: day(-3) }));
  expect(late.status()).toBe(422);
  expect(await errorOf(late)).toContain("the last one was issued on");
  // Neither of the two refused used a number.
  const next = await add({});
  await issue(next);
  expect(String((await read(next))[f.number.id])).toMatch(/-0002$/);
});

test("invoices brought from elsewhere keep their numbers, and the series goes on", async () => {
  const { api, workspaceId, appId, invoices, add, issue, read, f } = await invoicing();
  const year = new Date().getUTCFullYear();
  const imported = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/import`, {
    data: {
      typeId: invoices.id,
      columns: [f.number.id, f.customer.id],
      rows: [
        [`F${year}-0099`, "Before"],
        [`F${year}-A7`, "Another series"],
      ],
    },
  });
  expect(imported.ok(), await imported.text()).toBe(true);
  const next = await add({});
  expect((await issue(next)).status()).toBe(200);
  expect((await read(next))[f.number.id]).toBe(`F${year}-0100`);
});

test("an invoice is written, issued and closed on screen", async ({ browser }) => {
  const { api, workspaceId, appId, invoices, add, f } = await invoicing();
  const id = await add({ [f.customer.id]: "Atelier Nord" });
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  let refusals = 0;
  page.on("response", (response) => {
    if (response.status() === 422) refusals += 1;
  });
  await page.goto(`/w/${workspaceId}/a/${appId}/t/${invoices.id}/e/${id}`);
  await page.getByRole("button", { name: "Edit", exact: true }).first().click();
  await page.getByRole("button", { name: "+ Add a line" }).click();
  await page.getByLabel("Description, line 1").fill("Translation");
  await page.getByLabel("Quantity, line 1").fill("1,5");
  await page.getByLabel("Unit price, line 1").fill("100");
  await page.getByRole("button", { name: "+ Add a line" }).click();
  // A line with no description yet is refused, and is neither sent over and
  // over nor taken out of the form: both happened.
  await page.waitForTimeout(1500);
  expect(refusals).toBeLessThan(4);
  await page.getByLabel("Description, line 2").fill("Delivery");
  await page.getByLabel("Unit price, line 2").fill("10");
  await page.getByRole("button", { name: "Move line 2 up" }).click();
  await expect(page.getByLabel("Description, line 1")).toHaveValue("Delivery");
  await expect(page.getByTestId("lines-total")).toHaveText("€192.00");
  await page
    .getByRole("button", { name: /^(Save|Done)/ })
    .first()
    .click();

  await page.getByTestId("issue").getByRole("button", { name: "Issue" }).click();
  await page.getByRole("button", { name: "Issue it" }).click();
  await expect(page.getByTestId("issued")).toContainText(/Issued as F\d{4}-0001/);
  await expect(page.getByRole("row", { name: /Translation/ })).toContainText("€150.00");
  await expect(page.getByRole("button", { name: "Delete", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Edit", exact: true }).first().click();
  await expect(page.getByLabel("Note")).toBeVisible();
  await expect(page.getByLabel("Customer")).toHaveCount(0);
  await context.close();
});
