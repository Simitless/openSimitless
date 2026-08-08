import { expect, test } from "@playwright/test";
import { addMember, createField, createTable, entryPath, freshApp } from "./helpers";

/**
 * M60 P2 — comments on a record, which is also comments on a page.
 *
 * The claims worth pinning are about *who* rather than about storage: a
 * comment is how somebody who cannot change a record says something about it,
 * so the boundary is the record's own read access and nothing narrower. And
 * because a page is a record, the notebook gets the same thread without a
 * second implementation to keep in step.
 */

const commentsPath = (workspaceId: string, appId: string, entryId: string, typeId: string) =>
  `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}/comments?typeId=${typeId}`;

async function aRecord() {
  const app = await freshApp();
  const title = await createField(
    app.api,
    app.workspaceId,
    app.appId,
    app.tableId,
    "text",
    "Title",
  );
  const created = await app.api.post(entryPath(app.workspaceId, app.appId), {
    data: { typeId: app.tableId, data: { [title.id]: "Widget" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  return { ...app, entryId: ((await created.json()) as { id: string }).id };
}

test("a thread reads oldest first, and replies stay one level deep", async () => {
  const { api, workspaceId, appId, tableId, entryId } = await aRecord();
  const post = (body: string, parentId?: string) =>
    api.post(commentsPath(workspaceId, appId, entryId, tableId).split("?")[0] as string, {
      data: { typeId: tableId, body, parentId },
    });

  const first = await post("Is this price right?");
  expect(first.ok(), await first.text()).toBeTruthy();
  const firstId = ((await first.json()) as { id: string }).id;
  const reply = await post("Checked — it is.", firstId);
  expect(reply.ok(), await reply.text()).toBeTruthy();
  const replyId = ((await reply.json()) as { id: string }).id;

  // A reply to a reply joins the same thread rather than starting a staircase.
  const nested = await post("Thanks", replyId);
  expect(nested.ok(), await nested.text()).toBeTruthy();
  expect(((await nested.json()) as { parentId: string }).parentId).toBe(firstId);

  const listed = await api.get(commentsPath(workspaceId, appId, entryId, tableId));
  expect(listed.ok()).toBeTruthy();
  const { comments } = (await listed.json()) as {
    comments: { id: string; body: string; parentId: string | null; authorName: string }[];
  };
  expect(comments.map((c) => c.body)).toEqual([
    "Is this price right?",
    "Checked — it is.",
    "Thanks",
  ]);
  expect(comments[0]?.authorName, "the author is named, not just their id").toBeTruthy();
});

test("resolving keeps the words; deleting a comment takes its replies", async () => {
  const { api, workspaceId, appId, tableId, entryId } = await aRecord();
  const base = `/api/workspaces/${workspaceId}/applications/${appId}`;
  const opened = await api.post(`${base}/entries/${entryId}/comments`, {
    data: { typeId: tableId, body: "Needs a decision" },
  });
  const openedId = ((await opened.json()) as { id: string }).id;
  await api.post(`${base}/entries/${entryId}/comments`, {
    data: { typeId: tableId, body: "Agreed", parentId: openedId },
  });

  const resolved = await api.patch(`${base}/comments/${openedId}`, { data: { resolved: true } });
  expect(resolved.ok(), await resolved.text()).toBeTruthy();
  let listed = (await (
    await api.get(commentsPath(workspaceId, appId, entryId, tableId))
  ).json()) as {
    comments: { body: string; resolvedAt: string | null }[];
  };
  expect(listed.comments).toHaveLength(2);
  expect(listed.comments[0]?.resolvedAt, "resolving is not deleting").toBeTruthy();

  // A thread whose opening is gone reads as a conversation with a hole in it.
  const removed = await api.delete(`${base}/comments/${openedId}`);
  expect(removed.ok(), await removed.text()).toBeTruthy();
  listed = (await (await api.get(commentsPath(workspaceId, appId, entryId, tableId))).json()) as {
    comments: { body: string; resolvedAt: string | null }[];
  };
  expect(listed.comments).toHaveLength(0);
});

test("a member who may not edit this table can still comment on it", async () => {
  // The point of the permission choice: somebody who could edit the record
  // would have fixed the thing they are commenting about.
  const { api, workspaceId, appId, tableId, entryId } = await aRecord();
  const member = await addMember(api, workspaceId, "member");
  const base = `/api/workspaces/${workspaceId}/applications/${appId}`;

  const locked = await api.patch(`${base}/types/${tableId}`, {
    data: { config: { acl: { write: "admin" } } },
  });
  expect(locked.ok(), await locked.text()).toBeTruthy();

  const edit = await member.api.patch(`${base}/entries/${entryId}?typeId=${tableId}`, {
    data: { data: {} },
  });
  expect(edit.status(), "the table is admin-write").toBe(403);

  const said = await member.api.post(`${base}/entries/${entryId}/comments`, {
    data: { typeId: tableId, body: "This price looks wrong" },
  });
  expect(said.ok(), await said.text()).toBeTruthy();
});

test("a viewer can comment, and still cannot edit", async () => {
  // "Can comment, cannot edit": read-only is about the app's data, not about
  // having a voice. The reviewers and clients who get this role are exactly
  // the people whose remarks a record is waiting for.
  const { api, workspaceId, appId, tableId, entryId } = await aRecord();
  const viewer = await addMember(api, workspaceId, "viewer");
  const base = `/api/workspaces/${workspaceId}/applications/${appId}`;

  const edit = await viewer.api.patch(`${base}/entries/${entryId}?typeId=${tableId}`, {
    data: { data: {} },
  });
  expect(edit.status(), "the role is still read-only for records").toBe(403);

  const said = await viewer.api.post(`${base}/entries/${entryId}/comments`, {
    data: { typeId: tableId, body: "Was this meant to say Widget?" },
  });
  expect(said.ok(), await said.text()).toBeTruthy();
  const saidId = ((await said.json()) as { id: string }).id;

  // Resolving is thread-keeping rather than editing, and taking back your own
  // words is part of being able to say them.
  expect(
    (await viewer.api.patch(`${base}/comments/${saidId}`, { data: { resolved: true } })).ok(),
  ).toBeTruthy();
  expect((await viewer.api.delete(`${base}/comments/${saidId}`)).ok()).toBeTruthy();

  // …but nothing else about the role moved: no new records, no schema.
  const created = await viewer.api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: {} },
  });
  expect(created.status(), "commenting is not a licence to write records").toBe(403);
  const renamed = await viewer.api.patch(`${base}/types/${tableId}`, { data: { name: "Mine" } });
  expect(renamed.status(), "nor to change the schema").toBe(403);
});

test("somebody who cannot read the record cannot read or write its thread", async () => {
  const { api, workspaceId, appId, tableId, entryId } = await aRecord();
  const outsider = await addMember(api, workspaceId, "viewer");
  const base = `/api/workspaces/${workspaceId}/applications/${appId}`;

  // Shut the table to viewers entirely.
  const locked = await api.patch(`${base}/types/${tableId}`, {
    data: { config: { acl: { read: "admin" } } },
  });
  expect(locked.ok(), await locked.text()).toBeTruthy();

  expect(
    (await outsider.api.get(commentsPath(workspaceId, appId, entryId, tableId))).status(),
  ).toBe(403);
  const said = await outsider.api.post(`${base}/entries/${entryId}/comments`, {
    data: { typeId: tableId, body: "let me in" },
  });
  expect(said.status()).toBe(403);
});

test("one person's comment is not another's to delete", async () => {
  const { api, workspaceId, appId, tableId, entryId } = await aRecord();
  const member = await addMember(api, workspaceId, "member");
  const base = `/api/workspaces/${workspaceId}/applications/${appId}`;

  const mine = await api.post(`${base}/entries/${entryId}/comments`, {
    data: { typeId: tableId, body: "mine" },
  });
  const mineId = ((await mine.json()) as { id: string }).id;
  expect((await member.api.delete(`${base}/comments/${mineId}`)).status()).toBe(403);

  // …but an admin may, because moderation has to be possible.
  expect((await api.delete(`${base}/comments/${mineId}`)).ok()).toBeTruthy();
});

test("a comment cannot be threaded onto a record its author cannot see", async () => {
  // Without the parent check, a parent id from another record would attach a
  // comment to a conversation somewhere else entirely.
  const { api, workspaceId, appId, tableId, entryId } = await aRecord();
  const other = await createTable(api, workspaceId, appId, "Other");
  const otherField = await createField(api, workspaceId, appId, other.id, "text", "Name");
  const otherEntry = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: other.id, data: { [otherField.id]: "Elsewhere" } },
  });
  const otherId = ((await otherEntry.json()) as { id: string }).id;
  const base = `/api/workspaces/${workspaceId}/applications/${appId}`;

  const elsewhere = await api.post(`${base}/entries/${otherId}/comments`, {
    data: { typeId: other.id, body: "over here" },
  });
  const elsewhereId = ((await elsewhere.json()) as { id: string }).id;

  const crossed = await api.post(`${base}/entries/${entryId}/comments`, {
    data: { typeId: tableId, body: "sneaky", parentId: elsewhereId },
  });
  expect(crossed.status()).toBe(404);
});

test("mentioning somebody tells them, and never tells you about yourself", async () => {
  const { api, workspaceId, appId, tableId, entryId } = await aRecord();
  const colleague = await addMember(api, workspaceId, "member");
  const members = (await (await api.get(`/api/workspaces/${workspaceId}/members`)).json()) as {
    userId: string;
    email: string;
  }[];
  const them = members.find((member) => member.email === colleague.email);
  expect(them, "the colleague is a member").toBeTruthy();
  const me = members.find((member) => member.email !== colleague.email);

  const said = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}/comments`,
    {
      data: {
        typeId: tableId,
        // Both of us named, so the "never yourself" half is exercised by the
        // same write as the "tell them" half.
        body: `@[Them](user:${them?.userId}) and @[Me](user:${me?.userId}) — thoughts?`,
      },
    },
  );
  expect(said.ok(), await said.text()).toBeTruthy();

  await expect
    .poll(async () => {
      const mine = (await (await colleague.api.get("/api/notifications")).json()) as {
        kind: string;
        body: string | null;
      }[];
      return mine.filter((row) => row.kind === "mention");
    })
    .toHaveLength(1);

  // The bell shows what was said, not the token that carried it.
  const theirs = (await (await colleague.api.get("/api/notifications")).json()) as {
    kind: string;
    body: string | null;
  }[];
  const mention = theirs.find((row) => row.kind === "mention");
  expect(mention?.body).toContain("@Them");
  expect(mention?.body, "no raw token reaches a reader").not.toContain("user:");

  // And the author is not told about their own mention of themselves.
  const own = (await (await api.get("/api/notifications")).json()) as { kind: string }[];
  expect(own.filter((row) => row.kind === "mention")).toHaveLength(0);
});

test("a page is a record, so a page has a thread", async ({ browser }) => {
  const { api, workspaceId, appId } = await freshApp();
  const types = await (
    await api.get(`/api/workspaces/${workspaceId}/applications/${appId}/types`)
  ).json();
  let pageType = (types as { id: string; kind: string }[]).find((t) => t.kind === "page");
  if (!pageType) {
    const made = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/types`, {
      data: { kind: "page", name: "Pages" },
    });
    pageType = (await made.json()) as { id: string; kind: string };
  }
  const all = (await (
    await api.get(`/api/workspaces/${workspaceId}/applications/${appId}/types`)
  ).json()) as { id: string; kind: string; parentId: string | null }[];
  const fields = all.filter((t) => t.parentId === pageType.id);
  const page = await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: pageType.id,
      data: {
        [fields.find((f) => f.kind === "text")?.id as string]: "Runbook",
        [fields.find((f) => f.kind === "richtext")?.id as string]: "<p>Turn it off and on</p>",
      },
    },
  });
  const pageId = ((await page.json()) as { id: string }).id;

  const context = await browser.newContext({ storageState: await api.storageState() });
  const editor = await context.newPage();
  await editor.goto(`/w/${workspaceId}/a/${appId}/pages/${pageId}`);

  const panel = editor.getByTestId("comments");
  await expect(panel).toBeVisible();
  await panel.getByPlaceholder(/Say something/).fill("Should this section stay?");
  await panel.getByRole("button", { name: "Comment", exact: true }).click();
  await expect(panel.getByText("Should this section stay?")).toBeVisible();

  // And it is the record's thread, reachable through the record's own API.
  await expect
    .poll(async () => {
      const listed = await api.get(commentsPath(workspaceId, appId, pageId, pageType.id));
      const body = (await listed.json()) as { comments: unknown[] };
      return body.comments.length;
    })
    .toBe(1);

  await context.close();
});
