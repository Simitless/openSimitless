import type { APIRequestContext } from "@playwright/test";
import { expect, test } from "./fixtures";
import { addMember, createField, createTable, entryPath, freshApp, openTable } from "./helpers";

/**
 * B169 — the map: every record and not a page of them, coloured, with other
 * tables over them, and what is near a point.
 */
async function territory() {
  const app = await freshApp();
  const { api, workspaceId, appId, tableId } = app;
  const field = (table: string, kind: string, name: string, config = {}) =>
    createField(api, workspaceId, appId, table, kind, name, config).then(({ id }) => id);
  const name = await field(tableId, "text", "Name");
  const where = await field(tableId, "latlngmap", "Where");
  const stage = await field(tableId, "dropdownselect", "Stage", {
    options: ["Won", "Lost"],
    optionColors: { Won: "#16a34a", Lost: "#dc2626" },
  });
  const depots = (await createTable(api, workspaceId, appId, "Depots")).id;
  const depotName = await field(depots, "text", "Name");
  const depotAt = await field(depots, "latlng", "At");
  const base = entryPath(workspaceId, appId);
  const add = async (typeId: string, data: Record<string, unknown>, by = api) => {
    const made = await by.post(base, { data: { typeId, data } });
    expect(made.status(), await made.text()).toBe(201);
    return ((await made.json()) as { id: string }).id;
  };
  const customer = (label: string, lat: number, lng: number, how = "Won", by = api) =>
    add(tableId, { [name]: label, [where]: { lat, lng }, [stage]: how }, by);
  const configure = async (typeId: string, config: Record<string, unknown>) => {
    const res = await api.patch(
      `/api/workspaces/${workspaceId}/applications/${appId}/types/${typeId}`,
      { data: { config } },
    );
    expect(res.ok(), await res.text()).toBeTruthy();
  };
  const places = (by: APIRequestContext, query: Record<string, string> = {}) =>
    by.get(`${base}/places`, { params: { typeId: tableId, fieldId: where, ...query } });
  return {
    ...app,
    ...{ base, name, where, stage, depots, depotName, depotAt },
    ...{ add, customer, configure, places },
  };
}

test("every placed record is a dot, and only those that pass the filter", async () => {
  const t = await territory();
  await Promise.all(
    Array.from({ length: 205 }, (_, n) => t.customer(`C${n}`, 45 + n / 100, 3, n ? "Won" : "Lost")),
  );
  await t.add(t.tableId, { [t.name]: "Nowhere" });
  const all = await (await t.places(t.api, { colorFieldId: t.stage })).json();
  // More than the 200 a list answers at most.
  expect(all.places).toHaveLength(205);
  expect(all.truncated).toBe(false);
  expect(all.places.find((place: { label: string }) => place.label === "C0")).toMatchObject({
    lat: 45,
    lng: 3,
    color: "Lost",
  });

  const lost = await t.places(t.api, {
    filterTree: JSON.stringify({
      match: "all",
      conditions: [{ fieldId: t.stage, op: "eq", value: "Lost" }],
    }),
  });
  expect((await lost.json()).places).toHaveLength(1);
  expect((await t.places(t.api, { fieldId: t.name })).status()).toBe(400);
});

test("the map keeps to what its reader may see", async () => {
  const t = await territory();
  await t.customer("Theirs", 48, 2);
  const member = (await addMember(t.api, t.workspaceId, "member")).api;
  await t.customer("Mine", 49, 2, "Won", member);
  const labels = async () =>
    ((await (await t.places(member)).json()) as { places: { label: string }[] }).places.map(
      (place) => place.label,
    );
  expect((await labels()).sort()).toEqual(["Mine", "Theirs"]);

  await t.configure(t.tableId, { rowLevel: { read: true } });
  expect(await labels()).toEqual(["Mine"]);

  await t.configure(t.stage, {
    options: ["Won", "Lost"],
    optionColors: { Won: "#16a34a" },
    acl: { read: "admin" },
  });
  const coloured = await (await t.places(member, { colorFieldId: t.stage })).json();
  expect(coloured.places[0].color).toBeNull();
  const asked = await t.places(member, {
    filterTree: JSON.stringify({
      match: "all",
      conditions: [{ fieldId: t.stage, op: "eq", value: "Won" }],
    }),
  });
  expect(asked.status(), "a filter would say what the field holds").toBe(403);

  await t.configure(t.where, { acl: { read: "admin" } });
  expect((await t.places(member)).status()).toBe(403);
  await t.configure(t.tableId, { acl: { read: "admin" } });
  expect((await t.places(member)).status()).toBe(403);
});

test("two tables on one map, and what is near a customer by road", async ({ browser }) => {
  const t = await territory();
  // Two that overlap from afar, one alone, one far away.
  await t.customer("Acme", 48.85, 2.35);
  await t.customer("Bolt", 48.86, 2.36, "Lost");
  await t.customer("Crane", 45.76, 4.83);
  await t.add(t.depots, { [t.depotName]: "North depot", [t.depotAt]: { lat: 49.0, lng: 2.5 } });
  await t.add(t.depots, { [t.depotName]: "South depot", [t.depotAt]: { lat: 43.3, lng: 5.4 } });
  const made = await t.api.post(
    `/api/workspaces/${t.workspaceId}/applications/${t.appId}/perspectives`,
    {
      data: {
        typeId: t.tableId,
        name: "Territory",
        viewKind: "map",
        config: {
          geoFieldId: t.where,
          colorFieldId: t.stage,
          layers: [{ typeId: t.depots, fieldId: t.depotAt }],
        },
      },
    },
  );
  const { id: perspectiveId } = (await made.json()) as { id: string };
  const context = await browser.newContext({ storageState: await t.api.storageState() });
  const page = await context.newPage();
  await openTable(page, t.workspaceId, t.appId, perspectiveId);

  // Three around Paris in one bubble; Lyon and Marseille on their own.
  const bubble = page.locator(".simitless-map-bubble");
  const dots = page.locator("path.leaflet-interactive");
  await expect(bubble).toHaveText("3");
  await expect(dots).toHaveCount(2);
  await page.getByRole("checkbox", { name: "Depots" }).uncheck();
  await expect(bubble).toHaveText("2");
  await expect(dots).toHaveCount(1);
  await page.getByRole("checkbox", { name: "Depots" }).check();

  // Opening the bubble takes the map to what it holds.
  await expect(bubble).toHaveText("3");
  await bubble.click();
  await expect(bubble).toHaveCount(0);
  await expect(dots).toHaveCount(3);

  await page.locator("path.leaflet-interactive[fill='#dc2626']").click();
  await expect(page.locator(".leaflet-popup")).toContainText("Bolt");
  await page.locator(".leaflet-popup").getByRole("button", { name: "What is near" }).click();
  const near = page.getByTestId("map-near");
  await expect(near).toContainText("3 within 50 km of Bolt");
  await expect(near.getByRole("listitem")).toContainText(["Bolt", "Acme", "North depot"]);
  await near
    .getByRole("listitem")
    .filter({ hasText: "North depot" })
    .getByRole("button", { name: "By road" })
    .click();
  await expect(near.getByTestId("map-road")).toHaveText("12 km by road, 15 min");
  await page.getByLabel("within").fill("5");
  await expect(near).toContainText("2 within 5 km of Bolt");

  const depot = near.getByRole("link", { name: "Open" });
  await page.getByLabel("within").fill("50");
  await expect(depot).toHaveAttribute("href", new RegExp(`/t/${t.depots}/e/rec_`));
  await context.close();
});
