import { expect, request as pwRequest, test } from "@playwright/test";
import { API_BASE, createField, createTable, entryPath, freshApp, signUp } from "./helpers";

/**
 * M60 P2 — publishing a page, and the line publishing must not cross.
 *
 * A page share hands out a link with no session behind it, and the page's body
 * can embed live data. The temptation is to resolve those embeds as the page's
 * *author*, so the published page looks the way its author sees it — which
 * would mean publishing a how-to guide silently republished every row the
 * author could read.
 *
 * The rule instead is composition: an embed shows live data only if the thing
 * embedded is **already published in its own right**. These tests are mostly
 * about that rule holding from the outside, through the actual HTTP surface an
 * attacker would use.
 */

/** A caller with no session at all — the audience a public link really has. */
const anon = () => pwRequest.newContext({ baseURL: API_BASE });

const sharePath = (workspaceId: string, appId: string, pageId: string) =>
  `/api/workspaces/${workspaceId}/applications/${appId}/pages/${pageId}/share`;

/** Create a page, returning its id and the page type's ids. */
async function makePage(
  api: Awaited<ReturnType<typeof signUp>>["api"],
  workspaceId: string,
  appId: string,
  title: string,
  body: string,
) {
  const typesOf = async () =>
    (await (
      await api.get(`/api/workspaces/${workspaceId}/applications/${appId}/types`)
    ).json()) as { id: string; kind: string; parentId: string | null }[];
  let types = await typesOf();
  // The page container type is created on demand — an app with no notebook
  // pays nothing for the feature — so a test that wants a page makes it the
  // same way the tree does, and inherits its Title/Body fields.
  if (!types.some((node) => node.kind === "page" && node.parentId === null)) {
    const made = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/types`, {
      data: { kind: "page", name: "Pages" },
    });
    expect(made.ok(), await made.text()).toBeTruthy();
    types = await typesOf();
  }
  const pageType = types.find((node) => node.kind === "page" && node.parentId === null);
  expect(pageType, "the app should have a page type").toBeTruthy();
  const titleField = types.find((n) => n.parentId === pageType?.id && n.kind === "text");
  const bodyField = types.find((n) => n.parentId === pageType?.id && n.kind === "richtext");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: pageType?.id,
      data: { [titleField!.id]: title, [bodyField!.id]: body },
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id } = (await created.json()) as { id: string };
  return { pageId: id, pageTypeId: pageType!.id };
}

test("a published page is readable without a session, and unpublishing revokes it", async () => {
  const { api, workspaceId, appId } = await freshApp();
  const { pageId } = await makePage(
    api,
    workspaceId,
    appId,
    "Runbook",
    "<p>Turn it off and on</p>",
  );

  const published = await api.post(sharePath(workspaceId, appId, pageId));
  expect(published.ok(), await published.text()).toBeTruthy();
  const { token } = (await published.json()) as { token: string };

  const stranger = await anon();
  const page = await stranger.get(`/api/public/page/${token}`);
  expect(page.ok(), await page.text()).toBeTruthy();
  const shown = (await page.json()) as { title: string; body: string };
  expect(shown.title).toBe("Runbook");
  expect(shown.body).toContain("Turn it off and on");

  // Unpublishing has to actually revoke — a token that still worked would make
  // the control a decoration.
  const revoked = await api.delete(sharePath(workspaceId, appId, pageId));
  expect(revoked.ok()).toBeTruthy();
  expect((await stranger.get(`/api/public/page/${token}`)).status()).toBe(404);
  await stranger.dispose();
});

test("an embedded perspective goes live only once that perspective is itself published", async () => {
  const { api, workspaceId, appId } = await freshApp();
  const table = await createTable(api, workspaceId, appId, "Secrets");
  const title = await createField(api, workspaceId, appId, table.id, "text", "Title");
  const row = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: table.id, data: { [title.id]: "the-crown-jewels" } },
  });
  expect(row.ok(), await row.text()).toBeTruthy();

  const madeView = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives`,
    { data: { name: "All secrets", typeId: table.id, viewKind: "table", config: {} } },
  );
  expect(madeView.ok(), await madeView.text()).toBeTruthy();
  const view = (await madeView.json()) as { id: string };

  // A page embedding that view, published.
  const body = `<p>See below.</p><div data-embed="perspective" data-embed-id="${view.id}"></div>`;
  const { pageId } = await makePage(api, workspaceId, appId, "Report", body);
  const { token } = (await (await api.post(sharePath(workspaceId, appId, pageId))).json()) as {
    token: string;
  };

  const stranger = await anon();
  const before = (await (await stranger.get(`/api/public/page/${token}`)).json()) as {
    embeds: Record<string, string>;
  };
  // The page is public; the view is not. The embed must not resolve, and the
  // response must not hand out a token for it.
  expect(before.embeds).toEqual({});
  expect(JSON.stringify(before)).not.toContain("the-crown-jewels");

  // Now the maker publishes the view itself — a separate, deliberate act.
  const viewShare = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives/${view.id}/share`,
  );
  expect(viewShare.ok(), await viewShare.text()).toBeTruthy();
  const viewToken = ((await viewShare.json()) as { token: string }).token;

  const after = (await (await stranger.get(`/api/public/page/${token}`)).json()) as {
    embeds: Record<string, string>;
  };
  expect(after.embeds).toEqual({ [`perspective:${view.id}`]: viewToken });

  // And the token handed out is the ordinary perspective share, serving the
  // rows its own filter allows — the page added no access of its own.
  const rows = await stranger.get(`/api/public/p/${viewToken}`);
  expect(rows.ok()).toBeTruthy();
  expect(await rows.text()).toContain("the-crown-jewels");
  await stranger.dispose();
});

test("a table embed never goes live on a published page", async () => {
  // A whole table has no filter between it and a stranger, which is exactly why
  // perspective shares exist. Publishing a page must not become a second,
  // weaker way to expose one.
  const { api, workspaceId, appId } = await freshApp();
  const table = await createTable(api, workspaceId, appId, "Customers");
  const name = await createField(api, workspaceId, appId, table.id, "text", "Name");
  await api.post(entryPath(workspaceId, appId), {
    data: { typeId: table.id, data: { [name.id]: "acme-corp" } },
  });

  const body = `<div data-embed="table" data-embed-id="${table.id}"></div>`;
  const { pageId } = await makePage(api, workspaceId, appId, "Customer list", body);
  const { token } = (await (await api.post(sharePath(workspaceId, appId, pageId))).json()) as {
    token: string;
  };

  const stranger = await anon();
  const shown = await stranger.get(`/api/public/page/${token}`);
  const text = await shown.text();
  expect((JSON.parse(text) as { embeds: Record<string, string> }).embeds).toEqual({});
  expect(text).not.toContain("acme-corp");
  await stranger.dispose();
});

test("the page token opens that page and nothing else", async () => {
  const { api, workspaceId, appId } = await freshApp();
  const { pageId } = await makePage(api, workspaceId, appId, "Public", "<p>fine</p>");
  const secret = await makePage(api, workspaceId, appId, "Private", "<p>not for you</p>");
  const { token } = (await (await api.post(sharePath(workspaceId, appId, pageId))).json()) as {
    token: string;
  };

  const stranger = await anon();
  const shown = (await (await stranger.get(`/api/public/page/${token}`)).json()) as {
    title: string;
    body: string;
  };
  expect(shown.title).toBe("Public");
  expect(shown.body).not.toContain("not for you");

  // The share is per page, so the sibling stays shut even to someone holding a
  // valid token for this app.
  expect((await stranger.get(`/api/public/page/${secret.pageId}`)).status()).toBe(404);
  // And the token is not a key to the authenticated API either.
  const viaApi = await stranger.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/entries?typeId=${secret.pageTypeId}`,
  );
  expect(viaApi.ok()).toBeFalsy();
  await stranger.dispose();
});

test("a stranger cannot publish somebody else's page", async () => {
  const { api, workspaceId, appId } = await freshApp();
  const { pageId } = await makePage(api, workspaceId, appId, "Runbook", "<p>internal</p>");

  const outsider = await signUp();
  const attempt = await outsider.api.post(sharePath(workspaceId, appId, pageId));
  expect(attempt.ok()).toBeFalsy();

  // …and the page really is still unpublished, not merely refused loudly.
  const state = (await (await api.get(sharePath(workspaceId, appId, pageId))).json()) as {
    token: string | null;
  };
  expect(state.token).toBeNull();
});
