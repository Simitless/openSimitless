import { type APIRequestContext, expect, request as pwRequest, test } from "@playwright/test";
import { API_BASE, entryPath, freshApp } from "./helpers";

/**
 * B27 P2 — an app's landing page.
 *
 * P1 made publishing a page reachable, but only by an unguessable token —
 * which is exactly wrong for the URL you put on a business card. A landing is
 * the app's front door, so it is addressed by the app, and three things follow
 * that these tests hold:
 *
 * - it is public even when the app is **not** open (a private app can still
 *   have a public shopfront — that is the commonest case);
 * - it is **not** behind the app's passphrase (the landing is where a maker
 *   explains that there is one);
 * - and neither widens anything, because what a visitor gets is the maker's
 *   prose plus embeds of views published in their own right.
 */

/** A caller with no session at all — the audience a public URL really has. */
const anon = () => pwRequest.newContext({ baseURL: API_BASE });

async function makePage(
  api: APIRequestContext,
  workspaceId: string,
  appId: string,
  title: string,
  body: string,
): Promise<string> {
  const typesOf = async () =>
    (await (
      await api.get(`/api/workspaces/${workspaceId}/applications/${appId}/types`)
    ).json()) as { id: string; kind: string; parentId: string | null }[];
  let types = await typesOf();
  if (!types.some((node) => node.kind === "page" && node.parentId === null)) {
    const made = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/types`, {
      data: { kind: "page", name: "Pages" },
    });
    expect(made.ok(), await made.text()).toBeTruthy();
    types = await typesOf();
  }
  const pageType = types.find((node) => node.kind === "page" && node.parentId === null);
  const titleField = types.find((n) => n.parentId === pageType?.id && n.kind === "text");
  const bodyField = types.find((n) => n.parentId === pageType?.id && n.kind === "richtext");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: pageType?.id, data: { [titleField!.id]: title, [bodyField!.id]: body } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  return ((await created.json()) as { id: string }).id;
}

const nominate = (
  api: APIRequestContext,
  workspaceId: string,
  appId: string,
  landingPageId: string | null,
) =>
  api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { config: { landingPageId } },
  });

const landingPath = (workspaceId: string, appId: string) =>
  `/api/open/${workspaceId}/${appId}/landing`;

test("an app with no landing says so, and one with a landing serves it to a stranger", async () => {
  const { api, workspaceId, appId } = await freshApp();
  const visitor = await anon();

  // Before: no landing is a 404, the same answer a deleted one gives.
  expect((await visitor.get(landingPath(workspaceId, appId))).status()).toBe(404);

  const pageId = await makePage(api, workspaceId, appId, "Welcome", "<p>Our shopfront</p>");
  const set = await nominate(api, workspaceId, appId, pageId);
  expect(set.ok(), await set.text()).toBeTruthy();

  const served = await visitor.get(landingPath(workspaceId, appId));
  expect(served.status(), await served.text()).toBe(200);
  const body = (await served.json()) as { title: string; body: string; appName: string };
  expect(body.title).toBe("Welcome");
  expect(body.body).toContain("Our shopfront");
  expect(body.appName, "the landing names its app").toBeTruthy();
});

test("the landing is public even though the app is not open", async () => {
  // The commonest case: the marketing page is public, the data behind it is
  // not. `freshApp` leaves the app closed, so this is the default state.
  const { api, workspaceId, appId } = await freshApp();
  const pageId = await makePage(api, workspaceId, appId, "Shopfront", "<p>Coming soon</p>");
  await nominate(api, workspaceId, appId, pageId);

  const visitor = await anon();
  // The data surface refuses…
  expect((await visitor.get(`/api/open/${workspaceId}/${appId}`)).status()).toBe(404);
  // …and the front door does not.
  expect((await visitor.get(landingPath(workspaceId, appId))).status()).toBe(200);
});

test("the landing is not behind the app's passphrase", async () => {
  // Putting it behind the passphrase would leave nowhere to explain that
  // there is a passphrase.
  const { api, workspaceId, appId } = await freshApp();
  const pageId = await makePage(
    api,
    workspaceId,
    appId,
    "Members only",
    "<p>Ask us for the code</p>",
  );
  await nominate(api, workspaceId, appId, pageId);
  const opened = await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { open: true, openPassphrase: "sunflower2026" },
  });
  expect(opened.ok(), await opened.text()).toBeTruthy();

  const visitor = await anon();
  // The data surface demands the passphrase…
  expect((await visitor.get(`/api/open/${workspaceId}/${appId}`)).status()).toBe(401);
  // …and the landing is readable without it.
  const served = await visitor.get(landingPath(workspaceId, appId));
  expect(served.status(), await served.text()).toBe(200);
  expect((await served.json()).body).toContain("Ask us for the code");
});

test("a landing widens nothing: an unpublished embed stays dark", async () => {
  // Nominating a page publishes that page and nothing else. Same rule as the
  // token route, because it is the same loader.
  const { api, workspaceId, appId } = await freshApp();
  const pageId = await makePage(
    api,
    workspaceId,
    appId,
    "Guide",
    '<p>Before</p><div data-embed="perspective" data-embed-id="psp_never_published"></div>',
  );
  await nominate(api, workspaceId, appId, pageId);

  const visitor = await anon();
  const served = await visitor.get(landingPath(workspaceId, appId));
  const { embeds } = (await served.json()) as { embeds: Record<string, string> };
  expect(embeds).toEqual({});
});

test("un-nominating takes the front door away again", async () => {
  const { api, workspaceId, appId } = await freshApp();
  const pageId = await makePage(api, workspaceId, appId, "Welcome", "<p>Hello</p>");
  await nominate(api, workspaceId, appId, pageId);

  const visitor = await anon();
  expect((await visitor.get(landingPath(workspaceId, appId))).status()).toBe(200);

  const cleared = await nominate(api, workspaceId, appId, null);
  expect(cleared.ok(), await cleared.text()).toBeTruthy();
  expect((await visitor.get(landingPath(workspaceId, appId))).status()).toBe(404);
});

test("a maker nominates a page in the UI, and a visitor lands on it", async ({ browser }) => {
  const { api, workspaceId, appId } = await freshApp();
  const pageId = await makePage(api, workspaceId, appId, "Welcome", "<p>Our shopfront</p>");

  const authored = await browser.newContext({ storageState: await api.storageState() });
  const editor = await authored.newPage();
  await editor.goto(`/w/${workspaceId}/a/${appId}/pages/${pageId}`);
  // Clicked until it takes, rather than once.
  //
  // A click landing shortly after this page loads is sometimes swallowed —
  // observed roughly one run in six on a loaded machine, with no request sent
  // and no error raised, the box simply staying unticked. `check()` reported it
  // as "clicking the checkbox did not change its state" and a bare `click()`
  // plus `toBeChecked` reports it as an unticked box five seconds later, which
  // is the same thing said twice: the click never reached the handler. The
  // control itself is fine — the state it drives was fixed in #245, and 25
  // consecutive scripted runs outside the harness never reproduced it.
  //
  // So this retries the way a person does, and still fails if nominating is
  // genuinely broken rather than merely dropped.
  const landingBox = editor.getByTestId("page-landing").getByRole("checkbox");
  await expect(async () => {
    await landingBox.click();
    await expect(landingBox).toBeChecked({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });

  const stranger = await browser.newContext();
  const visitor = await stranger.newPage();
  await visitor.goto(`/open/${workspaceId}/${appId}`);

  await expect(visitor.getByTestId("app-landing")).toBeVisible();
  await expect(visitor.getByRole("heading", { name: "Welcome" })).toBeVisible();
  await expect(visitor.getByText("Our shopfront")).toBeVisible();
  // The data is still reachable — a front door, not a wall.
  await expect(visitor.getByRole("button", { name: /Open the app/ })).toBeVisible();

  await stranger.close();
  await authored.close();
});
