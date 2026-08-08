import { expect, test } from "@playwright/test";
import { createField, entryPath, freshApp, signUp } from "./helpers";

/**
 * M60 — the notebook pages an app's portal shows its end-users.
 *
 * The third way a page leaves the maker's workspace, after the share token and
 * the app landing, and the only one that needs an account: a portal reader gets
 * pages that have no public URL at all. The claims worth pinning are that the
 * maker's list is the whole of the permission — a page not on it is not on
 * offer, whoever asks — and that being in the portal grants prose and never
 * data.
 */

const portalPath = (workspaceId: string, appId: string) => `/api/portal/${workspaceId}/${appId}`;

/** An app with a notebook holding two pages: one for the portal, one not. */
async function anAppWithPages() {
  const app = await freshApp();
  const { api, workspaceId, appId } = app;
  const enabled = await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { config: { portalSignup: true } },
  });
  expect(enabled.ok(), await enabled.text()).toBeTruthy();

  const types = (await (
    await api.get(`/api/workspaces/${workspaceId}/applications/${appId}/types`)
  ).json()) as { id: string; kind: string; parentId: string | null }[];
  let pageType = types.find((type) => type.kind === "page");
  if (!pageType) {
    const made = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/types`, {
      data: { kind: "page", name: "Pages" },
    });
    pageType = (await made.json()) as { id: string; kind: string; parentId: string | null };
  }
  const all = (await (
    await api.get(`/api/workspaces/${workspaceId}/applications/${appId}/types`)
  ).json()) as { id: string; kind: string; parentId: string | null }[];
  const fields = all.filter((type) => type.parentId === pageType.id);
  const titleField = fields.find((field) => field.kind === "text")?.id as string;
  const bodyField = fields.find((field) => field.kind === "richtext")?.id as string;

  const makePage = async (title: string, body: string) => {
    const made = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: pageType.id, data: { [titleField]: title, [bodyField]: body } },
    });
    expect(made.ok(), await made.text()).toBeTruthy();
    return ((await made.json()) as { id: string }).id;
  };

  const helpId = await makePage("Getting started", "<p>Welcome aboard.</p>");
  const runbookId = await makePage("Runbook", "<p>Turn it off and on.</p>");
  return { ...app, pageTypeId: pageType.id, helpId, runbookId, titleField, bodyField };
}

/** A portal end-user of this app: a platform account plus a grant. */
async function aPortalUser(workspaceId: string, appId: string) {
  const visitor = await signUp();
  const claimed = await visitor.api.post(`${portalPath(workspaceId, appId)}/claim`, { data: {} });
  expect(claimed.status(), await claimed.text()).toBe(201);
  return visitor;
}

test("a portal shows the pages the maker chose, and only those", async () => {
  const { api, workspaceId, appId, helpId, runbookId } = await anAppWithPages();
  const visitor = await aPortalUser(workspaceId, appId);

  // Before the maker chooses anything, the portal has no pages at all — a
  // notebook is not published by existing.
  const before = await visitor.api.get(`${portalPath(workspaceId, appId)}/pages`);
  expect(before.ok(), await before.text()).toBeTruthy();
  expect(((await before.json()) as { pages: unknown[] }).pages).toHaveLength(0);

  const chosen = await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { config: { portalPageIds: [helpId] } },
  });
  expect(chosen.ok(), await chosen.text()).toBeTruthy();

  const listed = (await (
    await visitor.api.get(`${portalPath(workspaceId, appId)}/pages`)
  ).json()) as { pages: { id: string; title: string }[] };
  expect(listed.pages).toHaveLength(1);
  expect(listed.pages[0]?.id).toBe(helpId);
  expect(listed.pages[0]?.title, "named, so a reader knows what they are opening").toBe(
    "Getting started",
  );

  const read = await visitor.api.get(`${portalPath(workspaceId, appId)}/pages/${helpId}`);
  expect(read.ok(), await read.text()).toBeTruthy();
  expect(((await read.json()) as { body: string }).body).toContain("Welcome aboard");

  // The page the maker kept back is not forbidden — it is not on offer.
  const refused = await visitor.api.get(`${portalPath(workspaceId, appId)}/pages/${runbookId}`);
  expect(refused.status(), "the maker's list is the whole of the permission").toBe(404);
});

test("a page in a portal is not a page for anyone who asks", async () => {
  // The portal grant is what reaches these pages: they have no share token, so
  // there is no other door. A signed-in stranger with no grant is refused by
  // the portal's own guard, before pages are considered at all.
  const { api, workspaceId, appId, helpId } = await anAppWithPages();
  await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { config: { portalPageIds: [helpId] } },
  });

  const stranger = await signUp();
  expect((await stranger.api.get(`${portalPath(workspaceId, appId)}/pages`)).status()).toBe(403);
  expect(
    (await stranger.api.get(`${portalPath(workspaceId, appId)}/pages/${helpId}`)).status(),
  ).toBe(403);
});

test("removing a page from the list takes it back", async () => {
  const { api, workspaceId, appId, helpId } = await anAppWithPages();
  const visitor = await aPortalUser(workspaceId, appId);
  await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { config: { portalPageIds: [helpId] } },
  });
  expect((await visitor.api.get(`${portalPath(workspaceId, appId)}/pages/${helpId}`)).ok()).toBe(
    true,
  );

  const withdrawn = await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { config: { portalPageIds: [] } },
  });
  expect(withdrawn.ok(), await withdrawn.text()).toBeTruthy();
  expect(
    (await visitor.api.get(`${portalPath(workspaceId, appId)}/pages/${helpId}`)).status(),
  ).toBe(404);
});

test("a portal page grants prose, never the data it embeds", async () => {
  // The composition rule M60 P2 was built on, reaching its third door: an
  // embed draws live data only if the thing embedded is published in its own
  // right. Putting a page in the portal must not become a way to republish a
  // table to everyone who signed up.
  const { api, workspaceId, appId, tableId, pageTypeId, titleField, bodyField } =
    await anAppWithPages();
  const field = await createField(api, workspaceId, appId, tableId, "text", "Title");
  await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [field.id]: "Confidential" } },
  });

  const page = await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: pageTypeId,
      data: {
        [titleField]: "With an embed",
        [bodyField]: `<p>See the table</p><div data-embed="table" data-embed-id="${tableId}"></div>`,
      },
    },
  });
  const pageId = ((await page.json()) as { id: string }).id;
  await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { config: { portalPageIds: [pageId] } },
  });

  const visitor = await aPortalUser(workspaceId, appId);
  const read = (await (
    await visitor.api.get(`${portalPath(workspaceId, appId)}/pages/${pageId}`)
  ).json()) as { body: string; embeds: Record<string, string> };
  expect(read.body, "the prose is what was published").toContain("See the table");
  expect(
    Object.keys(read.embeds),
    "an unpublished table draws nothing, whoever is reading",
  ).toHaveLength(0);
});
