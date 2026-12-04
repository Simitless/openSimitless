import postgres from "postgres";
import { expect, request as pwRequest, test } from "./fixtures";
import {
  API_BASE,
  createApp,
  createTable,
  entryPath,
  freshApp,
  markEmailVerified,
  signUp,
} from "./helpers";

/**
 * B148 — what a deleted app leaves in the control database: nothing that was
 * only ever about it.
 *
 * The app's own data is in the workspace's database and goes with its
 * tables. What other people did *with* the app is not: who was let into its
 * portal, the organisations they were put in, the visitors its open page
 * took details from, and the public addresses of its pages are rows in the
 * control database, tied to the app by an id in a column and nothing else.
 * They used to stay until the whole workspace was deleted.
 *
 * One workspace, two apps set up the same way, one deleted. Every assertion
 * is made twice: gone for the one, untouched for the other. A purge that
 * matched on the workspace alone would pass the first half.
 */

const CONTROL_DB =
  process.env.CONTROL_DATABASE_URL ??
  "postgres://simitless:simitless@localhost:5433/simitless_control";

/** The control-plane tables the purge now clears. */
const TABLES = ["app_grants", "portal_orgs", "prospects", "page_shares"] as const;

async function rowsAbout(appId: string): Promise<Record<(typeof TABLES)[number], number>> {
  const sql = postgres(CONTROL_DB, { onnotice: () => {} });
  try {
    const counts = {} as Record<(typeof TABLES)[number], number>;
    for (const table of TABLES) {
      const [row] = await sql<{ n: number }[]>`
        SELECT count(*)::int AS n FROM ${sql(table)} WHERE app_id = ${appId}`;
      counts[table] = row?.n ?? 0;
    }
    return counts;
  } finally {
    await sql.end();
  }
}

type Api = Awaited<ReturnType<typeof signUp>>["api"];

/**
 * Give an app one of each: a portal user in an organisation, a visitor's
 * details from its open page, and a published page.
 */
async function lived(api: Api, workspaceId: string, appId: string, visitor: Api) {
  const app = `/api/workspaces/${workspaceId}/applications/${appId}`;

  // A portal that takes sign-ups, and an open page that asks who is looking.
  const configured = await api.patch(app, {
    data: {
      open: true,
      config: { portalSignup: true, collectUserData: { name: "required", email: "optional" } },
    },
  });
  expect(configured.ok(), await configured.text()).toBeTruthy();

  // 1. Somebody lets themselves into the portal, and is put in an organisation.
  const claimed = await visitor.post(`/api/portal/${workspaceId}/${appId}/claim`, { data: {} });
  expect(claimed.status(), await claimed.text()).toBe(201);
  const org = await api.post(`${app}/portal-orgs`, { data: { name: "Acme Supplies" } });
  expect(org.status(), await org.text()).toBe(201);
  const users = (await (await api.get(`${app}/portal-users`)).json()) as { userId: string }[];
  expect(users).toHaveLength(1);
  const placed = await api.patch(`${app}/portal-users/${users[0]?.userId}`, {
    data: { orgId: ((await org.json()) as { id: string }).id },
  });
  expect(placed.ok(), await placed.text()).toBeTruthy();

  // 2. A visitor with no account leaves their details at the open page.
  const anon = await pwRequest.newContext({ baseURL: API_BASE });
  const captured = await anon.post(`/api/open/${workspaceId}/${appId}/access`, {
    data: { name: "Ada Visitor", email: "ada@example.test" },
  });
  expect(captured.status(), await captured.text()).toBe(201);

  // 3. A page, published.
  const made = await api.post(`${app}/types`, { data: { kind: "page", name: "Pages" } });
  expect(made.ok(), await made.text()).toBeTruthy();
  const types = (await (await api.get(`${app}/types`)).json()) as {
    id: string;
    kind: string;
    parentId: string | null;
  }[];
  const pageType = types.find((node) => node.kind === "page" && node.parentId === null);
  const titleField = types.find((node) => node.parentId === pageType?.id && node.kind === "text");
  const page = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: pageType?.id, data: { [titleField?.id ?? ""]: "Runbook" } },
  });
  expect(page.ok(), await page.text()).toBeTruthy();
  const shared = await api.post(`${app}/pages/${((await page.json()) as { id: string }).id}/share`);
  expect(shared.ok(), await shared.text()).toBeTruthy();
  const { token } = (await shared.json()) as { token: string };
  expect((await anon.get(`/api/public/page/${token}`)).status()).toBe(200);
  await anon.dispose();

  return { token };
}

test("a deleted app takes what the control database held about it, and nothing of another app's", async () => {
  const { api, workspaceId, appId: kept } = await freshApp();
  const doomed = (await createApp(api, workspaceId)).id;
  await createTable(api, workspaceId, doomed);

  // One person, let into both portals: an account is not the app's to delete.
  const visitor = await signUp();
  await markEmailVerified(visitor.email);

  const ofKept = await lived(api, workspaceId, kept, visitor.api);
  const ofDoomed = await lived(api, workspaceId, doomed, visitor.api);

  const one = { app_grants: 1, portal_orgs: 1, prospects: 1, page_shares: 1 };
  expect(await rowsAbout(kept)).toEqual(one);
  expect(await rowsAbout(doomed)).toEqual(one);

  const deleted = await api.delete(`/api/workspaces/${workspaceId}/applications/${doomed}`);
  expect(deleted.status(), await deleted.text()).toBe(204);

  // Gone for the one…
  expect(await rowsAbout(doomed)).toEqual({
    app_grants: 0,
    portal_orgs: 0,
    prospects: 0,
    page_shares: 0,
  });
  // …and the other's are where they were.
  expect(await rowsAbout(kept)).toEqual(one);

  // From the outside. The page's address is gone, not broken: before this
  // the token outlived the table it pointed into.
  const anon = await pwRequest.newContext({ baseURL: API_BASE });
  expect((await anon.get(`/api/public/page/${ofDoomed.token}`)).status()).toBe(404);
  expect((await anon.get(`/api/public/page/${ofKept.token}`)).status()).toBe(200);
  await anon.dispose();

  // The other app's portal still knows its user, organisation and all.
  const users = (await (
    await api.get(`/api/workspaces/${workspaceId}/applications/${kept}/portal-users`)
  ).json()) as { email: string; orgId: string | null }[];
  expect(users.map((user) => user.email)).toEqual([visitor.email]);
  expect(users[0]?.orgId).toBeTruthy();
  const prospects = (await (
    await api.get(`/api/workspaces/${workspaceId}/applications/${kept}/prospects`)
  ).json()) as { name: string }[];
  expect(prospects.map((prospect) => prospect.name)).toEqual(["Ada Visitor"]);

  // And the person is still a person: their account was never the app's.
  expect((await visitor.api.get("/api/auth/get-session")).ok()).toBeTruthy();
  expect(
    (await visitor.api.post(`/api/portal/${workspaceId}/${kept}/claim`, { data: {} })).status(),
  ).toBe(200);
});

/**
 * B150 — a deleted app is taken out of the marketplace, and the maker is
 * told so before agreeing.
 *
 * Until this, the listing of a deleted app stayed up and installable, and
 * the only screen that could take it down was the settings of the app that
 * had just been deleted.
 *
 * Through the browser, because half of the decision is what the question
 * says. Two published apps in one workspace, one deleted, and somebody
 * else's copy installed from it beforehand: gone for the one, untouched for
 * the other, and the copy still the buyer's.
 */
test("a deleted app is taken out of the marketplace, and says so first", async ({ browser }) => {
  const { api, workspaceId, appId: kept } = await freshApp();
  const doomed = await createApp(api, workspaceId);
  await createTable(api, workspaceId, doomed.id);
  const stamp = Date.now();
  const titleOf = { doomed: `Client tracker ${stamp}`, kept: `Stock list ${stamp}` };

  const publish = async (appId: string, title: string) => {
    const app = `/api/workspaces/${workspaceId}/applications/${appId}`;
    const published = await api.post(`${app}/marketplace/publish`, {
      data: { title, description: "For the deletion test.", category: "other" },
    });
    expect(published.ok(), await published.text()).toBeTruthy();
    const status = (await (await api.get(`${app}/marketplace/listing`)).json()) as { id: string };
    return status.id;
  };
  const listingOfDoomed = await publish(doomed.id, titleOf.doomed);
  const listingOfKept = await publish(kept, titleOf.kept);

  // Somebody else installs it while it is there.
  const buyer = await freshApp();
  const installed = await buyer.api.post(
    `/api/workspaces/${buyer.workspaceId}/marketplace/listings/${listingOfDoomed}/install`,
    { data: {} },
  );
  expect(installed.ok(), await installed.text()).toBeTruthy();
  const copy = (await installed.json()) as { id: string };

  // The workspace's apps, by id. (There is no route for one app by its id:
  // asking for one is a 404 whether it exists or not.)
  const appsOf = async (who: Api, workspace: string) =>
    (
      (await (await who.get(`/api/workspaces/${workspace}/applications`)).json()) as {
        id: string;
      }[]
    ).map((app) => app.id);
  expect((await appsOf(api, workspaceId)).sort()).toEqual([kept, doomed.id].sort());

  const anon = await pwRequest.newContext({ baseURL: API_BASE });
  const inTheMarketplace = async (listingId: string) =>
    (await anon.get(`/api/marketplace/listings/${listingId}`)).status();
  expect(await inTheMarketplace(listingOfDoomed)).toBe(200);

  // 1. The question names the listing, by the title other people see.
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  const asked: string[] = [];
  let answer: "yes" | "no" = "no";
  page.on("dialog", (dialog) => {
    asked.push(dialog.message());
    void (answer === "yes" ? dialog.accept() : dialog.dismiss());
  });
  await page.goto(`/w/${workspaceId}/a/${doomed.id}`);
  await page
    .getByRole("navigation", { name: /data types/i })
    .getByRole("button", { name: /Settings/ })
    .click();
  // The panel has read the listing: the question no longer has to hedge.
  await expect(page.getByText(`Published as ${titleOf.doomed}`)).toBeVisible();
  await page.getByRole("button", { name: "Delete this app" }).click();
  expect(asked.at(-1)).toContain(`It is published in the marketplace as "${titleOf.doomed}"`);
  expect(asked.at(-1)).toContain("taken down from there");
  expect(asked.at(-1)).toContain("apps already installed from it are kept");
  // Answered no: nothing has happened yet.
  expect(await inTheMarketplace(listingOfDoomed)).toBe(200);

  // 2. Answered yes: the app goes, and its listing with it.
  answer = "yes";
  // Waited for by its answer and not by the app having gone: the listing is
  // deleted after the app's own row (the purge says why), so "the app is a
  // 404" is true a moment before "the listing is".
  const [deleted] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === "DELETE" &&
        response.url().endsWith(`/applications/${doomed.id}`),
    ),
    page.getByRole("button", { name: "Delete this app" }).click(),
  ]);
  expect(deleted.status()).toBe(204);
  expect(await appsOf(api, workspaceId)).toEqual([kept]);
  expect(await inTheMarketplace(listingOfDoomed)).toBe(404);
  const browse = (await (await anon.get("/api/marketplace/listings?category=other")).json()) as {
    listings: { id: string }[];
  };
  expect(browse.listings.map((listing) => listing.id)).not.toContain(listingOfDoomed);
  // It cannot be installed any more…
  const late = await freshApp();
  expect(
    (
      await late.api.post(
        `/api/workspaces/${late.workspaceId}/marketplace/listings/${listingOfDoomed}/install`,
        { data: {} },
      )
    ).status(),
  ).toBe(404);

  // 3. …the other app's listing is where it was…
  expect(await inTheMarketplace(listingOfKept)).toBe(200);

  // 4. …and the copy somebody installed is theirs, with the note of where
  // it came from.
  expect(await appsOf(buyer.api, buyer.workspaceId)).toContain(copy.id);
  expect(
    (
      await buyer.api.get(`/api/workspaces/${buyer.workspaceId}/applications/${copy.id}/types`)
    ).ok(),
  ).toBeTruthy();
  const sql = postgres(CONTROL_DB, { onnotice: () => {} });
  try {
    const [came] = await sql<{ listing_id: string }[]>`
      SELECT listing_id FROM marketplace_installs WHERE app_id = ${copy.id}`;
    expect(came?.listing_id).toBe(listingOfDoomed);
  } finally {
    await sql.end();
  }

  // 5. Written down as the unpublish it was, beside the deletion.
  const activity = (await (await api.get("/api/me/activity")).json()) as {
    kind: string;
    workspaceId: string | null;
  }[];
  const here = activity.filter((row) => row.workspaceId === workspaceId).map((row) => row.kind);
  expect(here).toContain("app.deleted");
  expect(here.filter((kind) => kind === "marketplace.unpublished")).toHaveLength(1);

  await context.close();
  await anon.dispose();
});
