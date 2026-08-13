import { expect, test } from "@playwright/test";
import { API_BASE_S3, addMember, createField, entryPath, freshApp } from "./helpers";

/**
 * B45 — the realtime bus across instances.
 *
 * Two API instances share one database and one Redis (:3001, which the
 * browser's websocket reaches, and :3002, the S3-configured sibling). Before
 * the fan-out, a lock taken through :3002 was REAL on :3001 — the stores
 * share Redis — but the event announcing it never crossed processes, so a
 * browser on :3001 learnt of it only from the 25-second safety poll. The
 * assertion timeouts here sit well under that poll: if the chip appears and
 * lifts in seconds, it travelled through Redis, not the poll.
 */

test("a lock taken through the OTHER instance reaches this one's browsers as a push", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  // Two fields: one to warm the second instance with (below) and one to take
  // the lock under test on. Whichever this spec locks, it must be a field the
  // colleague's own browser is NOT holding — an acquire against a held field
  // publishes nothing, and the spec would then be testing the refusal path
  // while reporting it as a lost event. It used to be, intermittently: every
  // field Input focused itself on mount, so opening the form claimed a lock
  // on whichever field mounted last. `expect(acquired)` below is what says so
  // out loud if that ever returns.
  const alpha = await createField(api, workspaceId, appId, tableId, "text", "Alpha");
  const beta = await createField(api, workspaceId, appId, tableId, "text", "Beta");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [alpha.id]: "a0", [beta.id]: "b0" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const entryId = ((await created.json()) as { id: string }).id;
  const colleague = await addMember(api, workspaceId, "member");

  // The colleague watches through :3001 (the web app's instance)…
  const context = await browser.newContext({ storageState: await colleague.api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}`);
  const tour = page.getByRole("button", { name: /got it/i });
  if (await tour.isVisible().catch(() => false)) await tour.click();
  await page.getByRole("button", { name: /^🗂/ }).first().click();
  await page.getByRole("button", { name: /Form/ }).click();
  // Guard: the accordion is actually open before anything is asserted about
  // its contents — a count-of-zero on a form that never mounted proves nothing.
  await expect(page.getByRole("button", { name: "Save" })).toBeVisible();
  const betaBlock = page.locator("label", { hasText: "Beta" });
  await expect(betaBlock.getByTestId("field-locked")).toHaveCount(0);

  // A record opened to look at claims nothing. Asserted here rather than left
  // implicit because the fan-out below cannot work if it is false — and when
  // it was false, what failed was the fan-out assertion 20 seconds later,
  // which is the wrong place to find out.
  const idle = await api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}` +
      `/entries/${entryId}/field-locks?typeId=${tableId}`,
  );
  expect(await idle.json(), "opening a record must not claim any field lock").toEqual({
    locks: {},
  });

  // …while the owner's lock arrives through :3002. Same account, same
  // cookie jar — the two instances share one database.
  const lockUrl =
    `${API_BASE_S3}/api/workspaces/${workspaceId}/applications/${appId}` +
    `/entries/${entryId}/fields/${beta.id}/lock?typeId=${tableId}`;

  /**
   * Warm :3002 before anything is timed.
   *
   * This spec is the only one that writes through the second instance, so it
   * was also the only one paying that instance's first-request cost —
   * compiling the route, opening a database pool, connecting the Redis
   * publisher — INSIDE the window that is supposed to measure the fan-out.
   * Cold it took over 20 seconds; warm it lands in about three, which is
   * what made this the suite's most persistent false failure. Warming on a
   * DIFFERENT field so the claim under test is still made from scratch.
   */
  const warmUrl =
    `${API_BASE_S3}/api/workspaces/${workspaceId}/applications/${appId}` +
    `/entries/${entryId}/fields/${alpha.id}/lock?typeId=${tableId}`;
  expect((await api.post(warmUrl, { data: {} })).ok()).toBeTruthy();
  expect((await api.delete(warmUrl)).ok()).toBeTruthy();

  // `acquired`, not `ok()`: a refused claim is a 200 carrying
  // `{acquired:false}` — an advisory lock somebody else holds is an answer,
  // not an error — and it publishes nothing. Asserting only the status let a
  // refusal here surface as a missing chip 20 seconds further down, pointing
  // at the fan-out for something that never travelled.
  const acquired = await api.post(lockUrl, { data: {} });
  expect(acquired.ok(), await acquired.text()).toBeTruthy();
  expect((await acquired.json()) as { acquired: boolean }).toMatchObject({ acquired: true });

  // Still strictly under the 25s catch-up poll, so this remains a claim
  // about the PUSH rather than about the fallback — but with headroom. At
  // 10s this was the first thing to fail whenever the whole suite was
  // running: two API instances, Vite and a browser pool on one machine make
  // the dev proxy's delivery lumpy, and the spec was then reporting load
  // rather than the fan-out it exists to prove. A flaky gate is worse than a
  // slightly looser one, because it teaches people to re-run instead of read.
  await expect(betaBlock.getByTestId("field-locked")).toBeVisible({ timeout: 20_000 });

  const released = await api.delete(lockUrl);
  expect(released.ok(), await released.text()).toBeTruthy();
  await expect(betaBlock.getByTestId("field-locked")).toHaveCount(0, { timeout: 20_000 });

  await context.close();
});
