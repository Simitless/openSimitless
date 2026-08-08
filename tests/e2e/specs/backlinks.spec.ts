import { expect, test } from "@playwright/test";
import { addMember, createField, createTable, entryPath, freshApp } from "./helpers";

/**
 * M60 P2 — backlinks: what points at a record.
 *
 * Not the relation kind (`/entries/:id/backlinks`, a field's value pointing at
 * a row) but the prose kind: a page that embeds this record, a comment that
 * mentioned it. The claims worth pinning are that the index follows the words —
 * it appears when somebody writes the reference, goes when they take it away or
 * delete what they wrote it in — and that it never shows a reader a record they
 * could not have opened themselves.
 */

const recordEmbed = (entryId: string, typeId: string) =>
  `<div data-embed="record" data-embed-id="${entryId}" data-embed-type="${typeId}"></div>`;

const linkedFrom = (workspaceId: string, appId: string, entryId: string, typeId: string) =>
  `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}/linked-from?typeId=${typeId}`;

interface Link {
  entryId: string;
  label: string;
  isPage: boolean;
  viaComment: boolean;
}

/** A record to point at, and a table of documents to point at it from. */
async function aTargetAndAWriter() {
  const app = await freshApp();
  const { api, workspaceId, appId, tableId } = app;
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");
  const target = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [title.id]: "The widget" } },
  });
  expect(target.ok(), await target.text()).toBeTruthy();

  const docs = await createTable(api, workspaceId, appId, "Notes");
  const name = await createField(api, workspaceId, appId, docs.id, "text", "Name");
  const body = await createField(api, workspaceId, appId, docs.id, "richtext", "Body");
  return {
    ...app,
    targetId: ((await target.json()) as { id: string }).id,
    docsId: docs.id,
    nameFieldId: name.id,
    bodyFieldId: body.id,
  };
}

test("a body that embeds a record shows up on the record it embeds", async () => {
  const { api, workspaceId, appId, tableId, targetId, docsId, nameFieldId, bodyFieldId } =
    await aTargetAndAWriter();

  const before = await api.get(linkedFrom(workspaceId, appId, targetId, tableId));
  expect(before.ok(), await before.text()).toBeTruthy();
  expect(((await before.json()) as { links: Link[] }).links).toHaveLength(0);

  const note = await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: docsId,
      data: {
        [nameFieldId]: "Runbook",
        [bodyFieldId]: `<p>See it here</p>${recordEmbed(targetId, tableId)}`,
      },
    },
  });
  expect(note.ok(), await note.text()).toBeTruthy();
  const noteId = ((await note.json()) as { id: string }).id;

  const after = (await (
    await api.get(linkedFrom(workspaceId, appId, targetId, tableId))
  ).json()) as { links: Link[] };
  expect(after.links).toHaveLength(1);
  expect(after.links[0]?.entryId).toBe(noteId);
  expect(after.links[0]?.label, "the source is named, not just its id").toBe("Runbook");
  expect(after.links[0]?.viaComment, "written in the body, not in a comment").toBe(false);

  // …and the record does not link to itself just for being pointed at.
  const other = (await (await api.get(linkedFrom(workspaceId, appId, noteId, docsId))).json()) as {
    links: Link[];
  };
  expect(other.links).toHaveLength(0);
});

test("taking the embed out of the body takes the backlink with it", async () => {
  const { api, workspaceId, appId, tableId, targetId, docsId, nameFieldId, bodyFieldId } =
    await aTargetAndAWriter();
  const note = await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: docsId,
      data: { [nameFieldId]: "Runbook", [bodyFieldId]: recordEmbed(targetId, tableId) },
    },
  });
  const noteId = ((await note.json()) as { id: string }).id;

  const edited = await api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/entries/${noteId}?typeId=${docsId}`,
    { data: { data: { [bodyFieldId]: "<p>Never mind.</p>" } } },
  );
  expect(edited.ok(), await edited.text()).toBeTruthy();

  const links = (await (
    await api.get(linkedFrom(workspaceId, appId, targetId, tableId))
  ).json()) as { links: Link[] };
  expect(links.links, "a backlink is a live fact about a body, not a record of one").toHaveLength(
    0,
  );
});

test("deleting what pointed at a record un-points it", async () => {
  const { api, workspaceId, appId, tableId, targetId, docsId, nameFieldId, bodyFieldId } =
    await aTargetAndAWriter();
  const note = await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: docsId,
      data: { [nameFieldId]: "Runbook", [bodyFieldId]: recordEmbed(targetId, tableId) },
    },
  });
  const noteId = ((await note.json()) as { id: string }).id;
  const removed = await api.delete(
    `/api/workspaces/${workspaceId}/applications/${appId}/entries/${noteId}?typeId=${docsId}`,
  );
  expect(removed.ok(), await removed.text()).toBeTruthy();

  const links = (await (
    await api.get(linkedFrom(workspaceId, appId, targetId, tableId))
  ).json()) as { links: Link[] };
  expect(links.links).toHaveLength(0);
});

test("mentioning a record in a comment links the record the comment is on", async () => {
  // The mention format was built carrying the target's table for exactly this:
  // "somebody mentioned this in a comment on the runbook" is a link to the
  // runbook, not to the comment, which has no page of its own.
  const { api, workspaceId, appId, tableId, targetId, docsId, nameFieldId } =
    await aTargetAndAWriter();
  const note = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: docsId, data: { [nameFieldId]: "Runbook" } },
  });
  const noteId = ((await note.json()) as { id: string }).id;

  const said = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/entries/${noteId}/comments`,
    {
      data: {
        typeId: docsId,
        body: `this is about @[The widget](entry:${targetId}:${tableId})`,
      },
    },
  );
  expect(said.ok(), await said.text()).toBeTruthy();
  const commentId = ((await said.json()) as { id: string }).id;

  let links = (await (await api.get(linkedFrom(workspaceId, appId, targetId, tableId))).json()) as {
    links: Link[];
  };
  expect(links.links).toHaveLength(1);
  expect(links.links[0]?.entryId).toBe(noteId);
  expect(links.links[0]?.viaComment, "and the reader is told which it is").toBe(true);

  // Deleting the words deletes the link they made.
  const removed = await api.delete(
    `/api/workspaces/${workspaceId}/applications/${appId}/comments/${commentId}`,
  );
  expect(removed.ok(), await removed.text()).toBeTruthy();
  links = (await (await api.get(linkedFrom(workspaceId, appId, targetId, tableId))).json()) as {
    links: Link[];
  };
  expect(links.links).toHaveLength(0);
});

test("a link from something you cannot read is not a link you are shown", async () => {
  // The index is written by whoever wrote the reference, and their permissions
  // are not the reader's. A backlink naming a record somebody cannot open still
  // tells them it exists.
  const { api, workspaceId, appId, tableId, targetId, docsId, nameFieldId, bodyFieldId } =
    await aTargetAndAWriter();
  const member = await addMember(api, workspaceId, "member");
  await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: docsId,
      data: { [nameFieldId]: "Secret plan", [bodyFieldId]: recordEmbed(targetId, tableId) },
    },
  });

  const locked = await api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${docsId}`,
    { data: { config: { acl: { read: "admin" } } } },
  );
  expect(locked.ok(), await locked.text()).toBeTruthy();

  const theirs = (await (
    await member.api.get(linkedFrom(workspaceId, appId, targetId, tableId))
  ).json()) as { links: Link[] };
  expect(theirs.links, "no title, no count, no trace").toHaveLength(0);

  // The admin who wrote it still sees it, so the emptiness above is the ACL
  // rather than the index having failed to record anything.
  const mine = (await (
    await api.get(linkedFrom(workspaceId, appId, targetId, tableId))
  ).json()) as {
    links: Link[];
  };
  expect(mine.links).toHaveLength(1);
});

test("a page is a record, so a page is a backlink like any other", async () => {
  const { api, workspaceId, appId, tableId, targetId } = await aTargetAndAWriter();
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
  const page = await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: pageType.id,
      data: {
        [fields.find((f) => f.kind === "text")?.id as string]: "Runbook",
        [fields.find((f) => f.kind === "richtext")?.id as string]: recordEmbed(targetId, tableId),
      },
    },
  });
  expect(page.ok(), await page.text()).toBeTruthy();

  const links = (await (
    await api.get(linkedFrom(workspaceId, appId, targetId, tableId))
  ).json()) as { links: Link[] };
  expect(links.links).toHaveLength(1);
  expect(links.links[0]?.isPage, "so the reader can be sent to the page's own screen").toBe(true);
});
