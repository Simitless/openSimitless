import { expect, test } from "@playwright/test";
import { newId } from "@simitless/core";
import {
  addMember,
  createApp,
  createWorkspace,
  dataOf,
  entryPath,
  freshApp,
  signUp,
} from "./helpers";

/**
 * M60 P1: notebook pages.
 *
 * A page is an entry of the app's one `page`-kind type (auto-created on first
 * use, with built-in Title/Body fields), tree-nested via `entries.parentId`
 * pointing at a SIBLING entry of the same type — the one respect in which a
 * page type behaves unlike an ordinary table, where `parentId` always points
 * at a DIFFERENT (enclosing) type's entry. That divergence is what this file
 * exists to pin: `routes/entries.ts`'s create validation, delete cascade and
 * per-descendant ownership check all needed a page-shaped branch alongside
 * their existing table-shaped one.
 */

async function createPageType(
  api: Awaited<ReturnType<typeof freshApp>>["api"],
  workspaceId: string,
  appId: string,
) {
  const created = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/types`, {
    data: { kind: "page", name: "Pages" },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const pageType = (await created.json()) as { id: string };

  const all = await api.get(`/api/workspaces/${workspaceId}/applications/${appId}/types`);
  const nodes = (await all.json()) as { id: string; parentId: string | null; kind: string }[];
  const title = nodes.find((node) => node.parentId === pageType.id && node.kind === "text");
  const body = nodes.find((node) => node.parentId === pageType.id && node.kind === "richtext");
  return { pageTypeId: pageType.id, titleFieldId: title!.id, bodyFieldId: body!.id };
}

test("creating a page type auto-provisions a Title and a Body field", async () => {
  const { api, workspaceId, appId } = await freshApp();
  const { titleFieldId, bodyFieldId } = await createPageType(api, workspaceId, appId);
  expect(titleFieldId).toBeTruthy();
  expect(bodyFieldId).toBeTruthy();
  expect(titleFieldId).not.toBe(bodyFieldId);
});

test("a page nests under a sibling page, not under a different type", async () => {
  const { api, workspaceId, appId } = await freshApp();
  const { pageTypeId, titleFieldId } = await createPageType(api, workspaceId, appId);
  const path = entryPath(workspaceId, appId);

  const root = await api.post(path, {
    data: { typeId: pageTypeId, data: { [titleFieldId]: "Handbook" } },
  });
  expect(root.ok(), await root.text()).toBeTruthy();
  const rootPage = (await root.json()) as { id: string };

  const child = await api.post(path, {
    data: { typeId: pageTypeId, parentId: rootPage.id, data: { [titleFieldId]: "Onboarding" } },
  });
  expect(child.ok(), await child.text()).toBeTruthy();
  const childPage = (await child.json()) as { id: string; parentId: string | null };
  expect(childPage.parentId).toBe(rootPage.id);

  // A parentId that doesn't name a real page (of THIS type) is refused. Must
  // be a syntactically valid entry id (not e.g. "ent_doesnotexist" — that's
  // a *table* name's prefix, not an entry id's, and fails the zod id shape
  // before the route's own 404 check ever runs, giving a misleading 400).
  const bogus = await api.post(path, {
    data: { typeId: pageTypeId, parentId: newId("entry"), data: {} },
  });
  expect(bogus.status()).toBe(404);

  // Listing with no parentId filter returns the whole tree (root + child).
  const all = await api.get(`${path}?typeId=${pageTypeId}`);
  const rows = (await all.json()) as { id: string }[];
  expect(rows.map((row) => row.id).sort()).toEqual([rootPage.id, childPage.id].sort());

  // Filtering by parentId returns only the direct children.
  const children = await api.get(`${path}?typeId=${pageTypeId}&parentId=${rootPage.id}`);
  const childRows = (await children.json()) as { id: string }[];
  expect(childRows.map((row) => row.id)).toEqual([childPage.id]);
});

test("deleting a page cascades to its whole sub-page tree", async () => {
  const { api, workspaceId, appId } = await freshApp();
  const { pageTypeId, titleFieldId } = await createPageType(api, workspaceId, appId);
  const path = entryPath(workspaceId, appId);

  const mk = async (parentId?: string) => {
    const res = await api.post(path, {
      data: {
        typeId: pageTypeId,
        ...(parentId ? { parentId } : {}),
        data: { [titleFieldId]: "x" },
      },
    });
    return ((await res.json()) as { id: string }).id;
  };
  const grandparent = await mk();
  const parent = await mk(grandparent);
  await mk(parent); // child
  await mk(grandparent); // sibling

  const del = await api.delete(`${path}/${grandparent}?typeId=${pageTypeId}`);
  expect(del.ok(), await del.text()).toBeTruthy();

  const remaining = await api.get(`${path}?typeId=${pageTypeId}`);
  const rows = (await remaining.json()) as { id: string }[];
  expect(
    rows.map((row) => row.id),
    "the whole tree (grandparent, parent, child, sibling) is gone",
  ).toEqual([]);
});

test("a member cannot delete a page tree containing another member's sub-page", async () => {
  const owner = await signUp();
  const workspace = await createWorkspace(owner.api);
  const app = await createApp(owner.api, workspace.id);
  const { pageTypeId, titleFieldId } = await createPageType(owner.api, workspace.id, app.id);
  const path = entryPath(workspace.id, app.id);

  // Row-level security applies per member — restrict this table to own-rows.
  const rowLevelPatch = await owner.api.patch(
    `/api/workspaces/${workspace.id}/applications/${app.id}/types/${pageTypeId}`,
    { data: { config: { rowLevel: { write: true } } } },
  );
  expect(rowLevelPatch.ok(), await rowLevelPatch.text()).toBeTruthy();

  const memberA = await addMember(owner.api, workspace.id, "member");

  const rootRes = await memberA.api.post(path, {
    data: { typeId: pageTypeId, data: { [titleFieldId]: "A's page" } },
  });
  expect(rootRes.ok(), await rootRes.text()).toBeTruthy();
  const root = (await rootRes.json()) as { id: string };

  // The workspace owner adds a sub-page under member A's page.
  const subRes = await owner.api.post(path, {
    data: { typeId: pageTypeId, parentId: root.id, data: { [titleFieldId]: "owner's sub-page" } },
  });
  expect(subRes.ok(), await subRes.text()).toBeTruthy();

  // Member A tries to delete their own root page, which would cascade into
  // deleting the owner's sub-page too — refused.
  const del = await memberA.api.delete(`${path}/${root.id}?typeId=${pageTypeId}`);
  expect(del.status()).toBe(403);

  const stillThere = await owner.api.get(`${path}?typeId=${pageTypeId}`);
  expect(((await stillThere.json()) as unknown[]).length).toBe(2);
});

test("a page shows up in ⌘K search, labeled distinctly from a table record", async () => {
  const { api, workspaceId, appId } = await freshApp();
  const { pageTypeId, titleFieldId } = await createPageType(api, workspaceId, appId);

  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: pageTypeId, data: { [titleFieldId]: "Runbook Zephyrine" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();

  const found = await api.get("/api/search?q=Zephyrine");
  expect(found.ok(), await found.text()).toBeTruthy();
  const { hits } = (await found.json()) as { hits: { kind: string; typeId?: string }[] };
  const hit = hits.find((candidate) => candidate.typeId === pageTypeId);
  expect(hit, "the page must be findable by title").toBeTruthy();
  expect(hit?.kind).toBe("page");
});

test("a page's data arrives and round-trips as ordinary cells (M62 unaffected)", async () => {
  const { api, workspaceId, appId } = await freshApp();
  const { pageTypeId, titleFieldId, bodyFieldId } = await createPageType(api, workspaceId, appId);
  const path = entryPath(workspaceId, appId);

  const created = await api.post(path, {
    data: { typeId: pageTypeId, data: { [titleFieldId]: "Ada" } },
  });
  const entry = (await created.json()) as { id: string; data: Record<string, unknown> };
  expect(entry.data[titleFieldId]).toEqual({ kind: "text", value: "Ada" });

  const updated = await api.patch(`${path}/${entry.id}?typeId=${pageTypeId}`, {
    data: { data: { [bodyFieldId]: "<p>hello</p>" } },
  });
  expect(updated.ok(), await updated.text()).toBeTruthy();
  const after = dataOf((await updated.json()) as { data: Record<string, unknown> });
  expect(after[titleFieldId]).toBe("Ada");
  expect(after[bodyFieldId]).toBe("<p>hello</p>");
});
