import { expect, type Page, test } from "./fixtures";
import { API_BASE, addMember, createField, entryPath, freshApp } from "./helpers";

/**
 * #12 P2 — the avatar stack: who else is on this screen.
 *
 * B44's chip says "somebody is editing THIS field". This says "somebody is
 * here at all", which is the thing you want to know *before* you start
 * typing. It grants and refuses nothing, so the assertions are about what
 * appears and — the half that is easy to get wrong — what disappears.
 */

async function openTable(page: Page, workspaceId: string, appId: string) {
  await page.goto(`/w/${workspaceId}/a/${appId}`);
  const tour = page.getByRole("button", { name: /got it/i });
  if (await tour.isVisible().catch(() => false)) await tour.click();
  await page.getByRole("button", { name: /^🗂/ }).first().click();
}

test("a colleague on the same table appears in the stack, and leaves it when they go", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [title.id]: "row" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const colleague = await addMember(api, workspaceId, "member");

  const ownerContext = await browser.newContext({ storageState: await api.storageState() });
  const ownerPage = await ownerContext.newPage();
  await openTable(ownerPage, workspaceId, appId);
  // Alone: no stack at all, rather than an empty container reserving space.
  await expect(ownerPage.getByTestId("presence-stack")).toHaveCount(0);

  const memberContext = await browser.newContext({
    storageState: await colleague.api.storageState(),
  });
  const memberPage = await memberContext.newPage();
  await openTable(memberPage, workspaceId, appId);

  // Each sees the other, and only the other — nobody is news to themselves.
  //
  // The timeouts here are generous on purpose. Arrival normally lands in well
  // under a second over the realtime push, but the hook also polls every 30s
  // precisely because a push can be lost (the dev server's websocket proxy
  // drops one now and then, and a real deployment can too). Asserting only
  // the push would make this spec fail on an artefact of the transport rather
  // than on the feature.
  const ownerStack = ownerPage.getByTestId("presence-stack");
  await expect(ownerStack).toBeVisible({ timeout: 35_000 });
  // Same patience as the line above, and for the same reason: a heartbeat
  // lost to the dev proxy expires the colleague after 45s, and the stack
  // empties until the next one lands. On the default 5s this assertion was
  // the one place in the file where that read as a failure — seen once on
  // 2026-08-13, passing 3/3 on re-run.
  await expect(ownerStack.locator("img, span[title], span")).not.toHaveCount(0, {
    timeout: 35_000,
  });
  await expect(memberPage.getByTestId("presence-stack")).toBeVisible({ timeout: 35_000 });

  // The colleague navigates away inside the app: the screen unmounts, the
  // leave is sent, and the owner's stack empties promptly. (A tab closed
  // outright skips the unmount and relies on the 45s TTL instead — the
  // backstop, not asserted here because waiting it out plus a refetch would
  // make this a 75-second test for a path with no UI of its own.)
  await memberPage.getByRole("link", { name: /^WS-/ }).first().click();
  await expect(ownerStack).toHaveCount(0, { timeout: 35_000 });

  await memberContext.close();
  await ownerContext.close();
});

test("two people on the SAME record see each other, and a different record is a different place", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");
  const ids: string[] = [];
  for (const value of ["alpha", "beta"]) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [title.id]: value } },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
    ids.push(((await created.json()) as { id: string }).id);
  }
  const [alphaId, betaId] = ids;
  const colleague = await addMember(api, workspaceId, "member");
  const recordUrl = (entryId: string) => `/w/${workspaceId}/a/${appId}/t/${tableId}/e/${entryId}`;

  const ownerContext = await browser.newContext({ storageState: await api.storageState() });
  const ownerPage = await ownerContext.newPage();
  await ownerPage.goto(recordUrl(alphaId as string));
  await expect(ownerPage.getByRole("heading", { name: "alpha" })).toBeVisible();
  const ownerStack = ownerPage.getByTestId("presence-stack");
  await expect(ownerStack).toHaveCount(0);

  // The colleague opens the OTHER record of the same table — same workspace,
  // same app, same type, different row.
  const memberContext = await browser.newContext({
    storageState: await colleague.api.storageState(),
  });
  const memberPage = await memberContext.newPage();
  await memberPage.goto(recordUrl(betaId as string));
  await expect(memberPage.getByRole("heading", { name: "beta" })).toBeVisible();

  // Waited for server-side rather than asserted straight away: "no stack yet"
  // is also what a colleague who has not arrived anywhere looks like, so the
  // negative below would pass for the wrong reason. Once the store says they
  // ARE somewhere, the owner's empty stack means the places are distinct —
  // which is what the `<typeId>:<entryId>` key exists for. With a type-only
  // key both records would be one room.
  await expect
    .poll(
      async () => {
        const here = await api.get(
          `${API_BASE}/api/workspaces/${workspaceId}/applications/${appId}` +
            `/presence?typeId=${tableId}&entryId=${betaId}`,
        );
        return ((await here.json()) as { viewers: string[] }).viewers.length;
      },
      { timeout: 35_000 },
    )
    .toBe(1);
  await expect(ownerStack).toHaveCount(0);
  await expect(memberPage.getByTestId("presence-stack")).toHaveCount(0);

  // Now the same record, and they find each other. Timeouts as generous as
  // the table test above, and for the same reason — the 30s poll is the
  // backstop when the dev proxy drops a push, and asserting only the push
  // tests the transport rather than the feature.
  await memberPage.goto(recordUrl(alphaId as string));
  await expect(memberPage.getByRole("heading", { name: "alpha" })).toBeVisible();
  await expect(ownerStack).toBeVisible({ timeout: 35_000 });
  await expect(memberPage.getByTestId("presence-stack")).toBeVisible({ timeout: 35_000 });

  // And leaving empties it. The back link, not another `goto`: a full page
  // load tears the document down without React unmounting, so the courtesy
  // leave never fires and only the 45s TTL would clear it. In-app navigation
  // is both the real path and the one that exercises the unmount.
  await memberPage.getByRole("link", { name: /^←/ }).first().click();
  await expect(ownerStack).toHaveCount(0, { timeout: 35_000 });

  await memberContext.close();
  await ownerContext.close();
});

/**
 * B54 (#12's last item) — the stack says WHERE, not only WHO.
 *
 * Two claims, and the first is the one that decays quietly: somebody merely
 * reading must read as reading. B49's autofocus bug made every opened form
 * claim its last field, and if that ever comes back this assertion is what
 * catches it — the label would say "in <field>" for a person who typed
 * nothing.
 */
test("the stack says where a colleague is, and reading is not editing", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const customer = await createField(api, workspaceId, appId, tableId, "text", "Customer");
  const notes = await createField(api, workspaceId, appId, tableId, "text", "Notes");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [customer.id]: "alpha", [notes.id]: "n0" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const entryId = ((await created.json()) as { id: string }).id;
  const colleague = await addMember(api, workspaceId, "member");
  const recordUrl = `/w/${workspaceId}/a/${appId}/t/${tableId}/e/${entryId}`;

  const ownerContext = await browser.newContext({ storageState: await api.storageState() });
  const ownerPage = await ownerContext.newPage();
  await ownerPage.goto(recordUrl);
  await expect(ownerPage.getByRole("heading", { name: "alpha" })).toBeVisible();

  const memberContext = await browser.newContext({
    storageState: await colleague.api.storageState(),
  });
  const memberPage = await memberContext.newPage();
  await memberPage.goto(recordUrl);
  await expect(memberPage.getByRole("heading", { name: "alpha" })).toBeVisible();

  // Arrived, holding nothing: named as reading, and no dot on the avatar.
  // Timeouts as generous as the tests above — same push, same 30s backstop.
  const ownerStack = ownerPage.getByTestId("presence-stack");
  await expect(ownerStack).toBeVisible({ timeout: 35_000 });
  await expect(ownerStack).toHaveAttribute("title", /\(reading\)/, { timeout: 35_000 });
  await expect(ownerStack.getByTestId("presence-editing")).toHaveCount(0);

  // Now the colleague puts the cursor in Notes, which claims that field's
  // lock. B44 already showed the claim as a chip beside the field; the same
  // fact now reaches the person who is looking at the top of the record.
  await memberPage.getByRole("button", { name: "Edit", exact: true }).click();
  await memberPage.getByLabel("Notes").click();

  await expect(ownerStack.getByTestId("presence-editing")).toHaveCount(1, { timeout: 35_000 });
  await expect(ownerStack).toHaveAttribute("title", /\(in Notes\)/);

  await memberContext.close();
  await ownerContext.close();
});

test("presence is scoped to the place, and refuses a table from another workspace", async () => {
  const mine = await freshApp();
  const theirs = await freshApp();

  // A place I can reach: my own table.
  const ok = await mine.api.get(
    `${API_BASE}/api/workspaces/${mine.workspaceId}/applications/${mine.appId}/presence?typeId=${mine.tableId}`,
  );
  expect(ok.ok(), await ok.text()).toBeTruthy();
  expect((await ok.json()) as { viewers: string[] }).toEqual({ viewers: [] });

  // Another workspace's table id, through MY app: the place is derived from
  // access-checked ids, so this is a 404 rather than a presence probe.
  const foreign = await mine.api.post(
    `${API_BASE}/api/workspaces/${mine.workspaceId}/applications/${mine.appId}/presence?typeId=${theirs.tableId}`,
    { data: {} },
  );
  expect(foreign.status()).toBe(404);
});
