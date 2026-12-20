import { expect, expectComplaint, type Page, test } from "./fixtures";
import { addMember, createField, entryPath, freshApp } from "./helpers";

/**
 * H6 — two *people* in one rich-text field.
 *
 * `collab-staleness.spec.ts` already opens one record twice and checks the text
 * crosses; both of those pages are the same account, so the join is authorised
 * against the same membership row and the awareness state carries one name.
 * This is the case the feature exists for and the one where the authorisation
 * can actually be wrong: a second member of the workspace, with their own
 * session, joining the same document.
 *
 * It was `test.fixme` from #87 — scaffolded before this environment could run a
 * database, against routes (`/workspaces/:id/applications/:id/entries/:id`)
 * that no longer exist. Rewritten rather than repaired.
 */

/** Open the record, wait for it to have loaded, then go into edit mode. */
async function openForEditing(page: Page, url: string, expected: string) {
  await page.goto(url);
  // Read mode first: reaching for Edit before the record has loaded tests the
  // loading state rather than the thing under test.
  await expect(page.getByText(expected)).toBeVisible({ timeout: 15_000 });
  await page
    .getByRole("button", { name: /^edit$/i })
    .first()
    .click();
  await expect(page.locator(".ProseMirror").first()).toBeVisible();
}

test("two members of a workspace edit one field and see each other's typing", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const notes = await createField(api, workspaceId, appId, tableId, "richtext", "Notes");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [notes.id]: "<p>agenda</p>" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id: entryId } = (await created.json()) as { id: string };

  // A colleague: their own account, invited into the workspace as a member.
  const colleague = await addMember(api, workspaceId, "member");

  const url = `/w/${workspaceId}/a/${appId}/t/${tableId}/e/${entryId}`;
  const ownerContext = await browser.newContext({ storageState: await api.storageState() });
  const colleagueContext = await browser.newContext({
    storageState: await colleague.api.storageState(),
  });
  const owner = await ownerContext.newPage();
  const other = await colleagueContext.newPage();
  await openForEditing(owner, url, "agenda");
  await openForEditing(other, url, "agenda");

  // Both directions. One-way would pass with a document that only ever
  // broadcasts from whoever joined first.
  await owner.locator(".ProseMirror").first().click();
  await owner.keyboard.press("End");
  await owner.keyboard.type(" — from the owner");
  await expect(other.locator(".ProseMirror").first()).toContainText("from the owner", {
    timeout: 20_000,
  });

  await other.locator(".ProseMirror").first().click();
  await other.keyboard.press("End");
  await other.keyboard.type(" — and the colleague");
  await expect(owner.locator(".ProseMirror").first()).toContainText("and the colleague", {
    timeout: 20_000,
  });

  await ownerContext.close();
  await colleagueContext.close();
});

/**
 * What a colleague's cursor *is*, on the page of the person looking at it.
 *
 * The test above failed about one run in thirty for as long as it existed,
 * always the same way: the first few characters the second person typed never
 * arrived. They were typed into the first person's **name**. The collaboration
 * extension draws another person's cursor as a name inside the text and ships
 * no styles for it; unstyled, the name was a line of its own in the middle of
 * the sentence, and the last text on that line — so a click at the end of it
 * put the browser's caret inside the name, which is not editable, for the 20 ms
 * the editor takes to notice. A test types within 20 ms of a click
 * (plugins/field-richtext/src/caret.ts).
 *
 * Asserted as what was wrong rather than as "the typing arrives", which is
 * the assertion that passed twenty-nine times in thirty.
 */
test("a colleague's cursor is a mark on the text, and a click near it lands in the text", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const notes = await createField(api, workspaceId, appId, tableId, "richtext", "Notes");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [notes.id]: "<p>agenda for thursday</p>" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id: entryId } = (await created.json()) as { id: string };
  const colleague = await addMember(api, workspaceId, "member");

  const url = `/w/${workspaceId}/a/${appId}/t/${tableId}/e/${entryId}`;
  const ownerContext = await browser.newContext({ storageState: await api.storageState() });
  const colleagueContext = await browser.newContext({
    storageState: await colleague.api.storageState(),
  });
  const owner = await ownerContext.newPage();
  const other = await colleagueContext.newPage();
  // Where the browser's caret is at the moment of each click — read inside the
  // page, in the click's own event, because 20 ms later the editor has moved
  // it and there is nothing left to see.
  await other.addInitScript(() => {
    const landed: { editable: boolean; in: string }[] = [];
    (window as unknown as { __landed: typeof landed }).__landed = landed;
    document.addEventListener(
      "click",
      () => {
        const node = document.getSelection()?.anchorNode;
        const element = node
          ? node.nodeType === 1
            ? (node as Element)
            : node.parentElement
          : null;
        if (!element?.closest(".ProseMirror")) return;
        landed.push({
          editable: (element as HTMLElement).isContentEditable,
          in: `${element.tagName}.${element.className}`,
        });
      },
      true,
    );
  });
  await openForEditing(owner, url, "agenda for thursday");
  await openForEditing(other, url, "agenda for thursday");

  // The owner's cursor goes to the end of the line, which is where the next
  // person clicks to carry on.
  await owner.locator(".ProseMirror").first().click();
  await owner.keyboard.press("End");
  await owner.keyboard.type(" at ten");
  await expect(other.locator(".ProseMirror").first()).toContainText("at ten", { timeout: 20_000 });
  const tag = other.locator(".collaboration-carets__label");
  await expect(tag).toHaveText("E2E User");

  // Out of the text's flow, and not something the pointer or the caret can be
  // in.
  const styled = await tag.evaluate((element) => {
    const style = getComputedStyle(element);
    return { position: style.position, userSelect: style.userSelect, pointer: style.pointerEvents };
  });
  expect(styled).toEqual({ position: "absolute", userSelect: "none", pointer: "none" });

  // The paragraph is the height it is for the person whose cursor it is, who
  // is not shown their own: one line, not a line and a name.
  const lineHeight = (page: Page) =>
    page
      .locator(".ProseMirror p")
      .first()
      .evaluate((paragraph) => paragraph.getBoundingClientRect().height);
  expect(await lineHeight(other)).toBe(await lineHeight(owner));

  // A click in the editor, and one aimed at the name itself.
  await other.locator(".ProseMirror").first().click();
  const box = await tag.boundingBox();
  await other.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
  const landed = await other.evaluate(
    () => (window as unknown as { __landed: { editable: boolean; in: string }[] }).__landed,
  );
  expect(landed.length).toBeGreaterThan(0);
  expect(landed.filter((click) => !click.editable)).toEqual([]);

  await ownerContext.close();
  await colleagueContext.close();
});

/** Count this page's saves and reads of one record. */
function watchRecord(page: Page, entryId: string) {
  const seen = { saves: 0, reads: 0 };
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (!path.endsWith(`/entries/${entryId}`)) return;
    if (request.method() === "PATCH") seen.saves += 1;
    if (request.method() === "GET") seen.reads += 1;
  });
  return seen;
}

/**
 * Who saves a shared edit, and how often everybody reads it back (B98).
 *
 * The shared document reaching a browser used to count there as an edit, so
 * every browser with the record open saved it — the same text, N times per
 * pause in one person's typing — and every save made every browser read the
 * record back, three or four times each. Two people, one sentence: two saves
 * and about fourteen reads.
 */
test("one person's typing is saved once, and read back once by each browser", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const notes = await createField(api, workspaceId, appId, tableId, "richtext", "Notes");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [notes.id]: "<p>agenda</p>" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id: entryId } = (await created.json()) as { id: string };
  const colleague = await addMember(api, workspaceId, "member");

  const url = `/w/${workspaceId}/a/${appId}/t/${tableId}/e/${entryId}`;
  const ownerContext = await browser.newContext({ storageState: await api.storageState() });
  const colleagueContext = await browser.newContext({
    storageState: await colleague.api.storageState(),
  });
  const owner = await ownerContext.newPage();
  const other = await colleagueContext.newPage();
  await openForEditing(owner, url, "agenda");
  await openForEditing(other, url, "agenda");
  // Let both pages finish loading before anything is counted.
  await owner.waitForLoadState("networkidle");
  await other.waitForLoadState("networkidle");
  const ownerSaw = watchRecord(owner, entryId);
  const otherSaw = watchRecord(other, entryId);
  // #527: once, in a full run, the owner's form left edit mode while this
  // save was pending, and the page showed the record as it was before the
  // typing. Nothing in the form closes it but Done, so the page was either
  // reloaded or remounted from above. Neither showed itself in sixty-four
  // runs made to provoke it, so the test now says which it was, if it
  // happens again: a navigation of the main frame is a reload, and none
  // means something above the form replaced it.
  const ownerNavigated: string[] = [];
  const ownerErrors: string[] = [];
  owner.on("framenavigated", (frame) => {
    if (frame === owner.mainFrame()) ownerNavigated.push(frame.url());
  });
  owner.on("console", (message) => {
    if (message.type() === "error") ownerErrors.push(message.text());
  });
  owner.on("pageerror", (error) => ownerErrors.push(error.message));

  await owner.locator(".ProseMirror").first().click();
  await owner.keyboard.press("End");
  await owner.keyboard.type(" — from the owner");
  await expect(other.locator(".ProseMirror").first()).toContainText("from the owner", {
    timeout: 20_000,
  });
  try {
    await expect(owner.getByTestId("autosave-status")).toHaveAttribute("data-state", "saved");
  } catch (failure) {
    const why = [
      `owner's page navigated ${ownerNavigated.length} time(s) since editing began`,
      ...ownerNavigated.map((url) => `  to ${url}`),
      `owner's console and page errors: ${ownerErrors.length}`,
      ...ownerErrors.map((text) => `  ${text}`),
    ].join("\n");
    throw new Error(`${(failure as Error).message}\n\n#527 diagnosis:\n${why}`);
  }
  // Long enough for a second save or a late read to have shown itself.
  await owner.waitForTimeout(2500);

  expect(ownerSaw, "the person who typed").toEqual({ saves: 1, reads: 1 });
  expect(otherSaw, "the person who watched").toEqual({ saves: 0, reads: 1 });
  // And the watcher's form never claimed to be saving somebody else's edit.
  await expect(other.getByTestId("autosave-status")).not.toHaveAttribute("data-state", "saved");

  await ownerContext.close();
  await colleagueContext.close();
});

/**
 * The other half of saving once: the text must still get stored when the
 * person who typed it is not there to store it. Closing a tab inside the
 * autosave pause is the ordinary way that happens. The shared document still
 * holds the text for as long as somebody has the field open, and it is gone
 * when the last of them leaves — unless one of them stores it on the way out.
 */
test("what the last person to leave has seen is stored, whoever typed it", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const notes = await createField(api, workspaceId, appId, tableId, "richtext", "Notes");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [notes.id]: "<p>agenda</p>" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id: entryId } = (await created.json()) as { id: string };
  const colleague = await addMember(api, workspaceId, "member");

  const url = `/w/${workspaceId}/a/${appId}/t/${tableId}/e/${entryId}`;
  const ownerContext = await browser.newContext({ storageState: await api.storageState() });
  const colleagueContext = await browser.newContext({
    storageState: await colleague.api.storageState(),
  });
  const owner = await ownerContext.newPage();
  const other = await colleagueContext.newPage();
  await openForEditing(owner, url, "agenda");
  await openForEditing(other, url, "agenda");

  // Somebody whose save never arrives: a tab that crashes, a connection that
  // drops between the last keystroke and the autosave. It is said by refusing
  // their save, with their page still open.
  //
  // It was first said by closing their tab "inside the autosave pause", and
  // that is not something a test can do. Closing a browser context takes a
  // moment, the page lives through it, and now and then its autosave fired on
  // the way out: the text was stored after all, by the person who typed it,
  // and the assertion below failed for being right about the wrong thing.
  await owner.route(`**/entries/${entryId}*`, (route) =>
    route.request().method() === "PATCH" ? route.abort() : route.continue(),
  );

  await owner.locator(".ProseMirror").first().click();
  await owner.keyboard.press("End");
  await owner.keyboard.type(" — typed and never saved");
  await expect(other.locator(".ProseMirror").first()).toContainText("typed and never saved", {
    timeout: 20_000,
  });

  const record = async () =>
    (
      (await (
        await api.get(`${entryPath(workspaceId, appId)}/${entryId}?typeId=${tableId}`)
      ).json()) as { entry: { updatedBy: string | null; data: Record<string, unknown> } }
    ).entry;
  const stored = async () => JSON.stringify((await record()).data[notes.id]);
  // The colleague did not type, so nothing has stored it yet: longer than the
  // autosave pause, and the typist's own attempts are being refused.
  await other.waitForTimeout(1500);
  expect(await stored()).not.toContain("typed and never saved");

  // …until they leave, and then it is they who stored it.
  await other.getByTestId("autosave-done").click();
  await expect.poll(stored).toContain("typed and never saved");
  const them = (await (await colleague.api.get("/api/auth/get-session")).json()) as {
    user: { id: string };
  };
  expect((await record()).updatedBy).toBe(them.user.id);

  await ownerContext.close();
  await colleagueContext.close();
});

/**
 * The same room, for somebody whose role says read-only.
 *
 * A viewer may open the record — that is what viewing is — but joining the
 * collaborative document is a WRITE, authorised against the field's write ACL
 * before the socket is upgraded. If that check ever stopped refusing, a viewer
 * would get a live editing channel into a record they cannot edit, and the
 * saved result would carry no trace of who did it.
 */
test("a viewer can read the record but not join its editing room", async ({ browser }) => {
  // The refused handshake is the assertion, not a defect: the browser reports
  // a 403 on the websocket because the server did exactly what this test came
  // to prove. Declared here rather than allowed everywhere, because the same
  // message anywhere else means the collaboration socket has broken.
  expectComplaint(
    /ws\/collab\/.*Unexpected response code: 403/,
    "this test's whole point is that the editing room refuses a viewer",
  );
  const { api, workspaceId, appId, tableId } = await freshApp();
  const notes = await createField(api, workspaceId, appId, tableId, "richtext", "Notes");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [notes.id]: "<p>read only</p>" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id: entryId } = (await created.json()) as { id: string };

  const viewer = await addMember(api, workspaceId, "viewer");
  const context = await browser.newContext({ storageState: await viewer.api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}/t/${tableId}/e/${entryId}`);
  await expect(page.getByText("read only")).toBeVisible({ timeout: 15_000 });

  // The socket, asked for directly rather than through whatever the UI happens
  // to render: the refusal must be the server's, not the absence of a button.
  const outcome = await page.evaluate(
    (qs) =>
      new Promise<string>((resolve) => {
        const socket = new WebSocket(`ws://localhost:5173/ws/collab/room?${qs}`);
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
    `workspaceId=${workspaceId}&appId=${appId}&typeId=${tableId}&entryId=${entryId}&fieldId=${notes.id}`,
  );
  expect(outcome, "a viewer must not get a live editing channel").not.toBe("opened");

  await context.close();
});
