import type { APIRequestContext } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  addMember,
  createField,
  createTable,
  dataOf,
  entryPath,
  freshApp,
  openTable,
} from "./helpers";

/**
 * B171 — the answers to each request side by side: who has quoted, who has
 * not, how long is left, and which one was taken.
 */
async function tenders() {
  const app = await freshApp();
  const { api, workspaceId, appId, tableId: quotes } = app;
  const field = (table: string, kind: string, name: string, config = {}) =>
    createField(api, workspaceId, appId, table, kind, name, config).then(({ id }) => id);
  const table = (name: string) => createTable(api, workspaceId, appId, name).then(({ id }) => id);
  const suppliers = await table("Suppliers");
  const supplierName = await field(suppliers, "text", "Name");
  const requests = await table("Requests");
  const f = {
    title: await field(requests, "text", "Title"),
    closes: await field(requests, "datetime", "Closes"),
    asked: await field(requests, "multiselect", "Asked", { targetTypeId: suppliers }),
    won: await field(requests, "objectselect", "Winner", { targetTypeId: quotes }),
    request: await field(quotes, "objectselect", "Request", { targetTypeId: requests }),
    supplier: await field(quotes, "objectselect", "Supplier", { targetTypeId: suppliers }),
    state: await field(quotes, "dropdownselect", "State", { options: ["Asked", "Refused"] }),
    diesel: await field(quotes, "number", "Diesel"),
    petrol: await field(quotes, "number", "Petrol"),
  };
  const base = entryPath(workspaceId, appId);
  const add = async (typeId: string, data: Record<string, unknown>, by = api) => {
    const made = await by.post(base, { data: { typeId, data } });
    expect(made.status(), await made.text()).toBe(201);
    return ((await made.json()) as { id: string }).id;
  };
  const supplier = (name: string) => add(suppliers, { [supplierName]: name });
  const [north, south, east] = [
    await supplier("North Oil"),
    await supplier("South Oil"),
    await supplier("East Oil"),
  ];
  const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
  const request = (title: string, hours: number | null, by = api) =>
    add(
      requests,
      {
        [f.title]: title,
        [f.asked]: [north, south, east],
        ...(hours === null ? {} : { [f.closes]: inHours(hours) }),
      },
      by,
    );
  const quote = (to: string, from: string, more: Record<string, unknown> = {}, by = api) =>
    add(quotes, { [f.request]: to, [f.supplier]: from, ...more }, by);
  const compare = (by: APIRequestContext, query: Record<string, string> = {}) =>
    by.get(`${base}/compare`, {
      params: {
        typeId: quotes,
        groupFieldId: f.request,
        whoFieldId: f.supplier,
        fieldIds: [f.state, f.diesel].join(","),
        deadlineFieldId: f.closes,
        choiceFieldId: f.won,
        expectedFieldId: f.asked,
        ...query,
      },
    });
  const read = async (by: APIRequestContext = api, query?: Record<string, string>) => {
    const res = await compare(by, query);
    expect(res.status(), await res.text()).toBe(200);
    return (await res.json()) as {
      groups: { id: string; label: string; expected: string[] }[];
      records: { id: string; data: Record<string, unknown>; hidden?: boolean }[];
      names: { refs: Record<string, string> };
    };
  };
  const configure = async (typeId: string, config: Record<string, unknown>) => {
    const res = await api.patch(
      `/api/workspaces/${workspaceId}/applications/${appId}/types/${typeId}`,
      { data: { config } },
    );
    expect(res.ok(), await res.text()).toBeTruthy();
  };
  const stored = async (typeId: string) =>
    (
      (await (await api.get(`${base}?typeId=${typeId}`)).json()) as {
        id: string;
        data: Record<string, unknown>;
      }[]
    ).map((record) => ({ id: record.id, data: dataOf(record) }));
  return {
    ...app,
    ...{ quotes, requests, suppliers, f, north, south, east },
    ...{ request, quote, compare, read, configure, stored },
  };
}

test("open requests come soonest first, with the answers and who should give one", async () => {
  const t = await tenders();
  await t.request("Closed", -1);
  const later = await t.request("Later", 48);
  await t.request("Whenever", null);
  const soon = await t.request("Soon", 1);
  const good = await t.quote(later, t.north, { [t.f.diesel]: 100 });
  const refused = await t.quote(later, t.south, { [t.f.state]: "Refused" });

  const open = await t.read();
  expect(open.groups.map((group) => group.label)).toEqual(["Soon", "Later", "Whenever"]);
  expect(open.groups[0]).toMatchObject({ id: soon, expected: [t.north, t.south, t.east] });
  // Named though East Oil has no quote anywhere.
  expect(open.names.refs[t.east]).toBe("East Oil");
  expect((await t.read(t.api, { all: "1" })).groups).toHaveLength(4);

  const filtered = await t.read(t.api, {
    filterTree: JSON.stringify({
      match: "all",
      conditions: [{ fieldId: t.f.state, op: "empty" }],
    }),
  });
  expect(filtered.records.find((record) => record.id === good)?.data[t.f.diesel]).toBe(100);
  const left = filtered.records.find((record) => record.id === refused);
  expect(left).toMatchObject({ hidden: true, data: { [t.f.supplier]: t.south } });
  expect(left?.data).not.toHaveProperty(t.f.state);
});

test("the comparison keeps to what its reader may see", async () => {
  const t = await tenders();
  const one = await t.request("One", 5);
  await t.quote(one, t.north, { [t.f.diesel]: 100 });
  const member = (await addMember(t.api, t.workspaceId, "member")).api;
  const mine = await t.quote(one, t.south, { [t.f.diesel]: 90 }, member);
  expect((await t.read(member)).records).toHaveLength(2);

  await t.configure(t.f.diesel, { acl: { read: "admin" } });
  expect(JSON.stringify((await t.read(member)).records)).not.toContain("100");
  await t.configure(t.quotes, { rowLevel: { read: true } });
  expect((await t.read(member)).records.map((record) => record.id)).toEqual([mine]);
  await t.configure(t.requests, { rowLevel: { read: true } });
  expect((await t.read(member)).groups).toEqual([]);
  await t.configure(t.requests, { acl: { read: "admin" } });
  expect((await t.compare(member)).status()).toBe(403);
});

test("a morning's work: a price by phone, a refusal, and the winner", async ({ browser }) => {
  const t = await tenders();
  const one = await t.request("Depot refill", 0.5);
  await t.request("Next week", 100);
  const quoted = await t.quote(one, t.north, { [t.f.diesel]: 110, [t.f.petrol]: 90 });
  const made = await t.api.post(
    `/api/workspaces/${t.workspaceId}/applications/${t.appId}/perspectives`,
    {
      data: {
        typeId: t.quotes,
        name: "Today",
        viewKind: "compare",
        config: { doneValues: ["Refused"] },
      },
    },
  );
  const { id } = (await made.json()) as { id: string };
  const context = await browser.newContext({ storageState: await t.api.storageState() });
  const page = await context.newPage();
  await openTable(page, t.workspaceId, t.appId, id);
  const view = page.getByTestId("compare-view");
  const refill = view.getByRole("region", { name: "Depot refill" });
  // The most pressing is already open, and nobody asked has been forgotten.
  await expect(refill).toContainText("1 of 3 done");
  await expect(refill).toContainText("2 to chase");
  await expect(refill.getByRole("row", { name: /East Oil/ })).toBeVisible();
  await expect(refill.locator("time")).toHaveText(/^(29|30):\d\d$/);

  // The first thing said about South Oil makes its record.
  await refill.getByRole("button", { name: "Diesel, South Oil: blank" }).click();
  await refill.getByRole("textbox", { name: "Diesel, South Oil" }).fill("100");
  await refill.getByRole("textbox", { name: "Diesel, South Oil" }).press("Enter");
  await expect(refill.getByRole("button", { name: "Diesel, South Oil: 100, best" })).toBeVisible();
  await expect(refill.getByRole("row", { name: /North Oil/ })).toContainText("+10.0%");
  await refill.getByRole("button", { name: "State, East Oil: blank" }).click();
  await refill.getByRole("combobox", { name: "State, East Oil" }).selectOption("Refused");
  await expect(refill).toContainText("3 of 3 done");

  await refill.getByRole("button", { name: "Choose North Oil" }).click();
  await expect(refill.getByRole("button", { name: "Undo the choice of North Oil" })).toBeVisible();
  await page.screenshot({ path: "test-results/compare.png", fullPage: true });
  const requests = await t.stored(t.requests);
  expect(requests.find((record) => record.id === one)?.data[t.f.won]).toBe(quoted);
  expect(await t.stored(t.quotes)).toHaveLength(3);
  await context.close();
});
