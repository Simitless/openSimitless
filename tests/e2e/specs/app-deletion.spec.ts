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
