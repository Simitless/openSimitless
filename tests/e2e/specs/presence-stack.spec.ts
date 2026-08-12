import { expect, type Page, test } from "@playwright/test";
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
  await expect(ownerStack.locator("img, span[title], span")).not.toHaveCount(0);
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
