import { expect, test } from "@playwright/test";
import { createField, entryPath, freshApp, openTable } from "./helpers";

/**
 * B77 — a record made with no connection survives the tab being closed, and a
 * refusal on replay is something a person can act on.
 *
 * The property that matters is **durability**, and it is the one the previous
 * attempt did not have: B68's held write lived in React Query's memory, so a
 * reload lost it. So the spec below reloads the page in the middle, which is
 * the whole point — an inspector puts the phone in a pocket and the browser
 * may be unloaded before they look at it again.
 *
 * `context.setOffline` rather than stubbing `fetch`: the code under test
 * branches on `navigator.onLine` and on a real transport failure, and a stub
 * would let both of those be wrong while the test passed.
 */

test("a record captured offline survives a reload and lands on reconnect", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  await createField(api, workspaceId, appId, tableId, "text", "Name");
  const perspective = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives`,
    { data: { typeId: tableId, name: "All", viewKind: "table", config: {} } },
  );
  const { id: perspectiveId } = (await perspective.json()) as { id: string };

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await openTable(page, workspaceId, appId, perspectiveId);

  await context.setOffline(true);
  await page.getByRole("button", { name: /new entry/i }).click();
  await page.locator('tbody input[type="text"]').first().fill("Counted in the basement");
  await page.getByRole("button", { name: /^save$/i }).click();

  // Captured, not saved — the word on screen is the promise being made.
  await expect(page.getByTestId("captures-panel")).toBeVisible();
  await expect(page.getByTestId("captures-waiting")).toContainText("1");

  // Nothing has reached the server while the connection is down.
  const during = await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`);
  expect((await during.json()) as unknown[]).toHaveLength(0);

  /**
   * The durability assertion, and the one everything above would have passed
   * without: a **fresh page**, which has no memory of the one that made the
   * capture. If the panel is there, the capture came off disk.
   *
   * A second page rather than a reload of the first, because reloading while
   * offline needs the app shell to come from the service worker and that is a
   * different feature's promise; this one is about the queue. The first page
   * is closed so the two cannot share a drain.
   *
   * The replay is blocked while that is checked, because a fresh page comes up
   * online and would otherwise drain the queue before the assertion could see
   * it — an aborted request reads as a transport failure, which is exactly the
   * outcome that leaves a capture queued.
   */
  await page.close();
  await context.setOffline(false);
  const reopened = await context.newPage();
  await reopened.route("**/api/workspaces/*/applications/*/entries", (route) => route.abort());
  await openTable(reopened, workspaceId, appId, perspectiveId);
  await expect(reopened.getByTestId("captures-panel")).toBeVisible();
  await expect(reopened.getByTestId("captures-waiting")).toContainText("1");

  // Let it through, and nudge the drain the way a returning connection does.
  await reopened.unroute("**/api/workspaces/*/applications/*/entries");
  await context.setOffline(true);
  await context.setOffline(false);

  // The panel empties itself once the queue drains — that is what "accepted"
  // looks like from here, and it is why an accepted capture is deleted rather
  // than marked done.
  await expect(reopened.getByTestId("captures-panel")).toBeHidden({ timeout: 20_000 });

  const after = await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`);
  const rows = (await after.json()) as { data: Record<string, unknown> }[];
  expect(rows).toHaveLength(1);
  expect(JSON.stringify(rows[0]?.data)).toContain("Counted in the basement");
});

test("a capture the server refuses is held with its reason, and can be thrown away", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  await createField(api, workspaceId, appId, tableId, "text", "Name");
  const perspective = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives`,
    { data: { typeId: tableId, name: "All", viewKind: "table", config: {} } },
  );
  const { id: perspectiveId } = (await perspective.json()) as { id: string };

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await openTable(page, workspaceId, appId, perspectiveId);

  await context.setOffline(true);
  await page.getByRole("button", { name: /new entry/i }).click();
  await page.locator('tbody input[type="text"]').first().fill("Recorded before the rule existed");
  await page.getByRole("button", { name: /^save$/i }).click();
  await expect(page.getByTestId("captures-waiting")).toContainText("1");

  // The world changes between capture and sync, which is the case this whole
  // design exists for. Here the table gains a required field the captured
  // record has no value for — the same shape as a period closing, a quota
  // filling, or a rule being added while somebody was underground.
  const required = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/types`, {
    data: {
      parentId: tableId,
      kind: "text",
      name: "Inspector",
      config: { required: true },
    },
  });
  expect(required.ok(), await required.text()).toBeTruthy();

  await context.setOffline(false);

  // Held, not lost, and carrying the server's own sentence rather than one of
  // ours — the server's names the field, and ours could not.
  const held = page.getByTestId("capture-held");
  await expect(held).toBeVisible({ timeout: 20_000 });
  await expect(held).toContainText(/Inspector/i);

  // Still nothing on the server: a refusal is a refusal.
  const during = await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`);
  expect((await during.json()) as unknown[]).toHaveLength(0);

  // And it stays held across a reload, because a held capture is somebody's
  // unfinished work and losing it at the moment they close a tab would be the
  // worst version of this feature.
  await page.reload();
  await expect(page.getByTestId("capture-held")).toBeVisible();

  await page.getByTestId("capture-discard").click();
  await expect(page.getByTestId("captures-panel")).toBeHidden();
  await page.reload();
  await expect(page.getByTestId("captures-panel")).toBeHidden();
});
