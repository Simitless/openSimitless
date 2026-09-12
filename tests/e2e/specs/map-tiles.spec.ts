import { expect, request as pwRequest, test } from "@playwright/test";
import { API_BASE, createField, entryPath, freshApp, openTable } from "./helpers";

/**
 * B73 — a map draws from the server this deployment configured, and from
 * nowhere else.
 *
 * The suite runs with `MAP_TILE_URL` pointed at a reserved `.invalid` host
 * (see `playwright.config.ts`), which does two jobs at once: it proves the
 * setting reaches the browser, and it means **no spec in this suite can fetch
 * a real OpenStreetMap tile** — if the plumbing broke and a default leaked
 * back in, the assertions below would find the wrong host in the `src`.
 *
 * The tile never loads, and that is fine. What is asserted is where the
 * browser was *asked* to go, which is the whole of what this setting controls.
 */

const TILES = "https://tiles.simitless.invalid";

test("the deployment's tile server is what the browser is told to use", async () => {
  const anon = await pwRequest.newContext({ baseURL: API_BASE });
  // Unauthenticated on purpose: a published page or a shared view can carry a
  // map, and a visitor with no session still has to be able to draw it.
  const meta = await anon.get("/api/meta/map-tiles");
  expect(meta.ok(), await meta.text()).toBeTruthy();
  const tiles = (await meta.json()) as { url: string; attribution: string };
  expect(tiles.url).toBe(`${TILES}/{z}/{x}/{y}.png`);
  expect(tiles.attribution).toContain("Test tiles");
});

test("a geo cell's thumbnail is one tile from that server, not an OSM embed", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const where = await createField(api, workspaceId, appId, tableId, "latlngmap", "Where");
  const created = await api.post(entryPath(workspaceId, appId), {
    // The Eiffel Tower, which lands in a known tile at zoom 15.
    data: { typeId: tableId, data: { [where.id]: { lat: 48.8584, lng: 2.2945 } } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const perspective = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives`,
    { data: { typeId: tableId, name: "Places", viewKind: "table", config: {} } },
  );
  expect(perspective.ok(), await perspective.text()).toBeTruthy();
  const { id: perspectiveId } = (await perspective.json()) as { id: string };

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await openTable(page, workspaceId, appId, perspectiveId);

  // The cell itself, which keeps its size whether or not a tile ever arrives.
  await expect(page.locator(`a[title="48.8584, 2.2945"]`)).toBeVisible();

  // The tile is asserted by its URL and not by being visible: this host does
  // not resolve, on purpose, so the image never paints and Playwright rightly
  // calls it hidden. Where the browser was *told* to go is the whole of what
  // this setting controls, and it is what a member's privacy turns on.
  //
  // The exact tile for that point at zoom 15, written out rather than
  // recomputed here — an assertion that re-derives the value from the same
  // formula only proves the code agrees with itself. `mapTiles.test.ts` checks
  // the projection; this checks that it reached an `<img>`.
  const tile = page.locator(`img[src^="${TILES}/"]`).first();
  await expect(tile).toHaveAttribute("src", `${TILES}/15/16592/11272.png`);

  // What this replaced. An iframe of openstreetmap.org's embed page, once per
  // row, was a whole third-party document that no setting could redirect.
  await expect(page.locator("iframe[src*='openstreetmap.org']")).toHaveCount(0);
});

/**
 * B74 — the geocoder, which is the heavier sibling of the tile server: a tile
 * says roughly where somebody looked, this sends the address they typed.
 *
 * The suite runs with `GEOCODER_URL` unset to empty (see
 * `playwright.config.ts`), which is the setting a deployment uses when it
 * wants nothing to leave — so this proves the *off* case, and means no spec
 * here can send a made-up address to OpenStreetMap's public Nominatim.
 */
test("address search says it is switched off rather than pretending to fail", async () => {
  const { api } = await freshApp();
  const answer = await api.get("/api/geocode?q=10%20Rue%20de%20Rivoli");

  // 501, not 502: nothing is broken. This deployment has chosen not to send
  // the addresses its members type to anybody, and reporting a decision as a
  // fault would send an operator hunting for an outage that does not exist.
  expect(answer.status()).toBe(501);
  expect(await answer.text()).toContain("GEOCODER_URL");

  // The guard below it still comes first: a two-character query is a bad
  // request whatever the geocoder situation is.
  const tooShort = await api.get("/api/geocode?q=ab");
  expect(tooShort.status()).toBe(400);
});
