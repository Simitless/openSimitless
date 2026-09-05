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
