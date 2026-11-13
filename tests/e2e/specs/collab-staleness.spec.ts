import { expect, expectComplaint, type Page, test } from "./fixtures";
import { createField, entryPath, freshApp, oneEntryPath, signUp } from "./helpers";

/**
 * A rich-text field's collaborative room must not outlive the people in it.
 *
 * The Yjs document is an in-memory cache of a value whose home is Postgres.
 * That is fine while somebody is editing — it is the whole point — but the room
 * used to survive the last person leaving, because y-websocket only evicts a
 * document when a persistence layer is registered and none was. A surviving
 * room is a second source of truth that nothing reconciles.
 *
 * Everything that writes a rich-text field from outside the editor then goes
 * missing: a workflow action, an importer, an AI draft, M58's per-record
 * translations, a plain API PATCH. The next reader opens the field, the room is
 * still there holding yesterday's text, and the client only seeds a room it
 * finds empty — so the write is invisible. Worse, the moment that reader types,
 * the editor serialises the stale room back to HTML and saves it over the top.
 * A silent read is a bug; a silent overwrite is data loss.
 */

/** Open the record, wait for it to actually load, then edit it. */
async function openForEditing(page: Page, url: string, expected: string) {
  await page.goto(url);
  // Read mode first. Reaching for Edit before the record has loaded is what a
  // human cannot do and a test can, and it tests the loading state rather than
  // the thing under test.
  await expect(page.getByText(expected)).toBeVisible({ timeout: 15_000 });
  await page
    .getByRole("button", { name: /^edit$/i })
    .first()
    .click();
  await expect(page.locator(".ProseMirror").first()).toBeVisible();
}

test("a body written through the API reaches the next editor to open it", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const notes = await createField(api, workspaceId, appId, tableId, "richtext", "Notes");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [notes.id]: "<p>first draft</p>" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id: entryId } = (await created.json()) as { id: string };

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  const url = `/w/${workspaceId}/a/${appId}/t/${tableId}/e/${entryId}`;

  // Open it once: this is what creates the room and fills it, and it is what
  // makes the rest of the test meaningful rather than trivially green.
  await openForEditing(page, url, "first draft");
  await expect(page.locator(".ProseMirror").first()).toContainText("first draft", {
    timeout: 20_000,
  });

  // Leave, so the room has nobody left in it.
  await page.goto(`/w/${workspaceId}/a/${appId}`);
  await expect(page.getByText("first draft")).toHaveCount(0);

  // Write from outside the editor, exactly as a workflow or an importer does.
  const patched = await api.patch(oneEntryPath(workspaceId, appId, tableId, entryId), {
    data: { data: { [notes.id]: "<p>second draft</p>" } },
  });
  expect(patched.ok(), await patched.text()).toBeTruthy();

  // Reopening must show what the database holds, not what the room remembers.
  await openForEditing(page, url, "second draft");
  await expect(page.locator(".ProseMirror").first()).toContainText("second draft", {
    timeout: 20_000,
  });
  await expect(page.locator(".ProseMirror").first()).not.toContainText("first draft", {
    timeout: 20_000,
  });

  await context.close();
});

/**
 * The other half of the same change: evicting empty rooms must not cost us the
 * feature the rooms exist for. Two people in one field, no save and no reload —
 * this text arrives over the shared document or it does not arrive at all.
 */
test("two clients editing one field still see each other", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const notes = await createField(api, workspaceId, appId, tableId, "richtext", "Notes");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [notes.id]: "<p>shared</p>" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id: entryId } = (await created.json()) as { id: string };

  const context = await browser.newContext({ storageState: await api.storageState() });
  const url = `/w/${workspaceId}/a/${appId}/t/${tableId}/e/${entryId}`;
  const first = await context.newPage();
  const second = await context.newPage();
  await openForEditing(first, url, "shared");
  await openForEditing(second, url, "shared");

  // Both pages share one browser context, and only one of them is in front: the
  // second was opened last. Keystrokes sent to the page that is not in front are
  // not applied by the editor in every Chromium build — in this sandbox's the
  // text never reached the document at all, and the test read as a sync failure
  // when sync was never asked to do anything. A person types in the tab they are
  // looking at, so the test does the same.
  await first.bringToFront();
  await first.locator(".ProseMirror").first().click();
  await first.keyboard.press("End");
  await first.keyboard.type(" and typed live");
  await expect(second.locator(".ProseMirror").first()).toContainText("and typed live", {
    timeout: 20_000,
  });

  await context.close();
});

/**
 * Joining a room is a WRITE, and it is now refused before the socket is
 * upgraded rather than closed a moment after — worth pinning down, because a
 * refusal that silently stopped refusing would hand any signed-in stranger a
 * live editing channel into someone else's record, ACL and all.
 *
 * The room path in the URL is deliberately a lie here: the server derives the
 * document from the authorised ids and never trusts that path, so guessing it
 * buys an attacker nothing. What matters is the ids in the query.
 */
test("a stranger cannot join the room for someone else's field", async ({ browser }) => {
  // See collab.spec.ts: the refused handshake is what this test asserts, so
  // the browser reporting it is the pass rather than a complaint.
  expectComplaint(
    /ws\/collab\/.*Unexpected response code: 403/,
    "this test's whole point is that the room refuses a stranger",
  );
  const owner = await freshApp();
  const notes = await createField(
    owner.api,
    owner.workspaceId,
    owner.appId,
    owner.tableId,
    "richtext",
    "Notes",
  );
  const created = await owner.api.post(entryPath(owner.workspaceId, owner.appId), {
    data: { typeId: owner.tableId, data: { [notes.id]: "<p>private</p>" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id: entryId } = (await created.json()) as { id: string };

  const query =
    `workspaceId=${owner.workspaceId}&appId=${owner.appId}&typeId=${owner.tableId}` +
    `&entryId=${entryId}&fieldId=${notes.id}`;
  const tryJoin = (page: Page) =>
    page.evaluate(
      (qs) =>
        new Promise<string>((resolve) => {
          const socket = new WebSocket(`ws://localhost:5173/ws/collab/guessed-room?${qs}`);
          const timer = setTimeout(() => resolve("no-open"), 8000);
          socket.onopen = () => {
            clearTimeout(timer);
            resolve("opened");
          };
          socket.onclose = () => {
            clearTimeout(timer);
            resolve("refused");
          };
        }),
      query,
    );

  // Somebody with a perfectly good account of their own, and no business here.
  const stranger = await signUp();
  const strangerContext = await browser.newContext({
    storageState: await stranger.api.storageState(),
  });
  const strangerPage = await strangerContext.newPage();
  await strangerPage.goto("/");
  expect(await tryJoin(strangerPage)).not.toBe("opened");
  await strangerContext.close();

  // The positive control: the same URL, for the person it belongs to. Without
  // this the test would still pass if joining were broken for everyone.
  const ownerContext = await browser.newContext({ storageState: await owner.api.storageState() });
  const ownerPage = await ownerContext.newPage();
  await ownerPage.goto("/");
  expect(await tryJoin(ownerPage)).toBe("opened");
  await ownerContext.close();
});

/**
 * Collaboration is an enhancement, and a reader must not lose their document
 * when it is unavailable.
 *
 * Waiting for a room to sync is right; waiting forever is not. A blocked
 * upgrade, a restarting server, or a network with opinions would otherwise
 * leave a blank box where the text should be — text that is sitting perfectly
 * safe in Postgres — with no way to read or edit it. Past the deadline this
 * degrades to the single-user editor, which is what a field without a room has
 * always used.
 */
test("a room that never syncs falls back to an editor, not a blank box", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const notes = await createField(api, workspaceId, appId, tableId, "richtext", "Notes");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [notes.id]: "<p>still readable</p>" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id: entryId } = (await created.json()) as { id: string };

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  // Cut the collaboration socket specifically. Everything else — the record
  // query, the save — is untouched, which is the situation being modelled: the
  // data is reachable and only the room is not.
  await page.route("**/ws/collab/**", (route) => route.abort());

  await openForEditing(
    page,
    `/w/${workspaceId}/a/${appId}/t/${tableId}/e/${entryId}`,
    "still readable",
  );
  // The editor arrives, holding what storage holds, and takes typing.
  await expect(page.locator(".ProseMirror").first()).toContainText("still readable", {
    timeout: 20_000,
  });
  await page.locator(".ProseMirror").first().click();
  await page.keyboard.press("End");
  await page.keyboard.type(" and editable");
  await expect(page.locator(".ProseMirror").first()).toContainText("and editable");

  await context.close();
});
