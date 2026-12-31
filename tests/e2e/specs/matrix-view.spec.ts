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
 * B170 — a table as a grid of two of its fields: every site against every
 * supplier, the squares nobody has filled included, changed where they stand.
 */
async function accounts() {
  const app = await freshApp();
  const { api, workspaceId, appId, tableId } = app;
  const field = (table: string, kind: string, name: string, config = {}) =>
    createField(api, workspaceId, appId, table, kind, name, config).then(({ id }) => id);
  const table = (name: string) => createTable(api, workspaceId, appId, name).then(({ id }) => id);
  const clients = await table("Clients");
  const clientName = await field(clients, "text", "Name");
  const sites = await table("Sites");
  const siteName = await field(sites, "text", "Name");
  const siteClient = await field(sites, "objectselect", "Client", { targetTypeId: clients });
  const suppliers = await table("Suppliers");
  const supplierName = await field(suppliers, "text", "Name");
  const site = await field(tableId, "objectselect", "Site", { targetTypeId: sites });
  const supplier = await field(tableId, "objectselect", "Supplier", { targetTypeId: suppliers });
  const state = await field(tableId, "dropdownselect", "State", {
    options: ["Asked", "Open", "Refused"],
    optionColors: { Open: "#16a34a", Refused: "#dc2626" },
  });
  const base = entryPath(workspaceId, appId);
  const add = async (typeId: string, data: Record<string, unknown>, by = api) => {
    const made = await by.post(base, { data: { typeId, data } });
    expect(made.status(), await made.text()).toBe(201);
    return ((await made.json()) as { id: string }).id;
  };
  const acme = await add(clients, { [clientName]: "Acme" });
  const bolt = await add(clients, { [clientName]: "Bolt" });
  const lille = await add(sites, { [siteName]: "Lille", [siteClient]: acme });
  const lyon = await add(sites, { [siteName]: "Lyon", [siteClient]: acme });
  const nice = await add(sites, { [siteName]: "Nice", [siteClient]: bolt });
  const north = await add(suppliers, { [supplierName]: "North Oil" });
  const south = await add(suppliers, { [supplierName]: "South Oil" });
  const account = (where: string, who: string, how: string, by = api) =>
    add(tableId, { [site]: where, [supplier]: who, [state]: how }, by);
  const configure = async (typeId: string, config: Record<string, unknown>) => {
    const res = await api.patch(
      `/api/workspaces/${workspaceId}/applications/${appId}/types/${typeId}`,
      { data: { config } },
    );
    expect(res.ok(), await res.text()).toBeTruthy();
  };
  const matrix = (by: APIRequestContext, query: Record<string, string> = {}) =>
    by.get(`${base}/matrix`, {
      params: {
        typeId: tableId,
        rowFieldId: site,
        columnFieldId: supplier,
        valueFieldId: state,
        ...query,
      },
    });
  const read = async (by: APIRequestContext = api, query?: Record<string, string>) => {
    const res = await matrix(by, query);
    expect(res.status(), await res.text()).toBe(200);
    return (await res.json()) as {
      rows: { key: string; label: string }[];
      columns: { label: string }[];
      groups: { label: string }[] | null;
      names: { refs: Record<string, string> };
      cells: { id: string; row: string; value?: unknown; hidden?: boolean }[];
    };
  };
  const stored = async () =>
    (
      (await (await api.get(`${base}?typeId=${tableId}`)).json()) as {
        data: Record<string, unknown>;
      }[]
    ).map(dataOf);
  return {
    ...app,
    ...{ base, clients, sites, siteClient, suppliers, supplierName, site, supplier, state },
    ...{ acme, lille, lyon, nice, north, south },
    ...{ add, account, configure, matrix, read, stored },
  };
}

const labels = (items: { label: string }[]) => items.map((item) => item.label);

test("every heading is there, used or not, and a filter hides nothing silently", async () => {
  const t = await accounts();
  const open = await t.account(t.lille, t.north, "Open");
  const refused = await t.account(t.nice, t.south, "Refused");
  const all = await t.read();
  expect(labels(all.rows)).toEqual(["Lille", "Lyon", "Nice"]);
  expect(labels(all.columns)).toEqual(["North Oil", "South Oil"]);
  expect(all.cells).toHaveLength(2);

  const narrowed = await t.read(t.api, { rowsBy: t.siteClient, rowsIn: t.acme });
  expect(labels(narrowed.rows)).toEqual(["Lille", "Lyon"]);
  expect(labels(narrowed.groups ?? [])).toEqual(["Acme", "Bolt"]);
  expect(narrowed.cells.map((cell) => cell.id)).toEqual([open]);

  const filtered = await t.read(t.api, {
    filterTree: JSON.stringify({
      match: "all",
      conditions: [{ fieldId: t.state, op: "eq", value: "Open" }],
    }),
  });
  expect(filtered.cells.find((cell) => cell.id === open)).toMatchObject({ value: "Open" });
  const left = filtered.cells.find((cell) => cell.id === refused);
  expect(left).toMatchObject({ hidden: true });
  expect(left).not.toHaveProperty("value");

  expect((await t.matrix(t.api, { columnFieldId: t.site })).status()).toBe(400);
  // An option field can be an axis as well, in the order of its options.
  const byState = await t.read(t.api, { columnFieldId: t.state, valueFieldId: t.supplier });
  expect(labels(byState.columns)).toEqual(["Asked", "Open", "Refused"]);
  // A link in a square comes with its name: the page of records may not have it.
  expect(byState.names.refs).toEqual({ [t.north]: "North Oil", [t.south]: "South Oil" });
});

test("each of the three tables keeps its own rules", async () => {
  const t = await accounts();
  await t.account(t.lille, t.north, "Open");
  const member = (await addMember(t.api, t.workspaceId, "member")).api;
  const mine = await t.account(t.lyon, t.north, "Asked", member);
  expect((await t.read(member)).cells).toHaveLength(2);

  await t.configure(t.tableId, { rowLevel: { read: true } });
  expect((await t.read(member)).cells.map((cell) => cell.id)).toEqual([mine]);
  await t.configure(t.supplierName, { acl: { read: "admin" } });
  expect(JSON.stringify((await t.read(member)).columns)).not.toContain("Oil");
  await t.configure(t.sites, { rowLevel: { read: true } });
  expect((await t.read(member)).rows).toEqual([]);
  await t.configure(t.suppliers, { acl: { read: "admin" } });
  expect((await t.matrix(member)).status()).toBe(403);
  await t.configure(t.state, { options: ["Asked"], acl: { read: "admin" } });
  expect((await t.matrix(member)).status()).toBe(403);
});

test("a square is filled, changed and set with its whole column", async ({ browser }) => {
  const t = await accounts();
  await t.account(t.lille, t.north, "Asked");
  const made = await t.api.post(
    `/api/workspaces/${t.workspaceId}/applications/${t.appId}/perspectives`,
    {
      data: {
        typeId: t.tableId,
        name: "Openings",
        viewKind: "matrix",
        config: { rowsBy: t.siteClient },
      },
    },
  );
  const { id } = (await made.json()) as { id: string };
  const context = await browser.newContext({ storageState: await t.api.storageState() });
  const page = await context.newPage();
  await openTable(page, t.workspaceId, t.appId, id);
  const grid = page.getByTestId("matrix-view");
  await expect(grid.getByTestId("matrix-counts")).toHaveText("Asked 1empty 5");

  await grid.getByRole("button", { name: "Fill Lyon, North Oil" }).click();
  await grid.getByRole("combobox", { name: "Lyon, North Oil" }).selectOption("Open");
  await expect(grid.getByRole("button", { name: "Lyon, North Oil: Open" })).toBeVisible();
  await grid.getByRole("button", { name: "Lille, North Oil: Asked" }).click();
  await grid.getByRole("combobox", { name: "Lille, North Oil" }).selectOption("Refused");
  await expect(grid.getByTestId("matrix-counts")).toHaveText("Open 1Refused 1empty 4");
  await page.screenshot({ path: "test-results/matrix.png" });

  // Only the rows on screen: Nice belongs to the other client.
  await t.account(t.nice, t.north, "Asked");
  await grid.getByRole("combobox", { name: "Which rows" }).selectOption({ label: "Acme" });
  await expect(grid.getByRole("rowheader")).toHaveText(["Lille", "Lyon"]);
  await grid.getByRole("columnheader").getByRole("button", { name: "North Oil" }).click();
  const line = grid.getByTestId("matrix-line");
  await line.getByRole("combobox").selectOption("Open");
  await line.getByRole("button", { name: "Set all 2 filled" }).click();
  await expect(grid.getByTestId("matrix-counts")).toHaveText("Open 2empty 2");

  expect(
    (await t.stored()).map((data) => `${data[t.site]} ${data[t.supplier]} ${data[t.state]}`).sort(),
  ).toEqual(
    [
      `${t.lille} ${t.north} Open`,
      `${t.lyon} ${t.north} Open`,
      `${t.nice} ${t.north} Asked`,
    ].sort(),
  );
  await context.close();
});

test("a refused square says why and keeps what was typed", async ({ browser }) => {
  const t = await accounts();
  const note = await createField(t.api, t.workspaceId, t.appId, t.tableId, "number", "Litres", {
    max: 100,
  });
  const made = await t.api.post(
    `/api/workspaces/${t.workspaceId}/applications/${t.appId}/perspectives`,
    {
      data: {
        typeId: t.tableId,
        name: "Volumes",
        viewKind: "matrix",
        config: { valueFieldId: note.id },
      },
    },
  );
  const { id } = (await made.json()) as { id: string };
  const context = await browser.newContext({ storageState: await t.api.storageState() });
  const page = await context.newPage();
  await openTable(page, t.workspaceId, t.appId, id);
  const grid = page.getByTestId("matrix-view");
  await grid.getByRole("button", { name: "Fill Nice, South Oil" }).click();
  const square = grid.getByRole("textbox", { name: "Nice, South Oil" });
  await square.fill("500");
  await square.press("Enter");
  await expect(grid.getByRole("alert")).toContainText("Litres");
  await expect(square).toHaveValue("500");
  await square.fill("12,5");
  await square.press("Enter");
  await expect(grid.getByRole("button", { name: "Nice, South Oil: 12.5" })).toBeVisible();
  await expect(grid.getByRole("alert")).toHaveCount(0);
  expect(await t.stored()).toHaveLength(1);
  await context.close();
});
