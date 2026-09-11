import { expect, test } from "@playwright/test";
import { createField, entryPath, freshApp, openTable } from "./helpers";

/**
 * Pressing Save with no network says something, and the change still lands.
 *
 * The PWA has had an offline read cache and a banner since backlog #10 — "some
 * data may be out of date" — which is about *reading* and says nothing about
 * the case that costs somebody their work. What a write did offline was worse
 * than an unhelpful message: React Query's default `networkMode: "online"`
 * **pauses** a mutation rather than attempting it, so there was no request, no
 * error, and nothing at all on screen. Press Save, watch nothing happen, and
 * have no way to tell whether the record exists.
 *
 * B77 took the *creation* half of this away: a new record made with no
 * connection is now captured to disk and survives the tab closing, which the
 * held write never did — `offline-capture.spec.ts` owns that half now. An
 * **edit** deliberately stayed behind, because an edit sends only the fields
 * this session touched (B44's merge) and replaying that subset against a
 * record that has since moved on is the one thing that merge exists to
 * prevent. So an edit still needs a connection, and B68's message is what says
 * so. This spec is what stops that message quietly disappearing from the door
 * it still guards.
 *
 * Playwright takes the context genuinely offline, so this is the real
 * condition rather than a stubbed rejection. Both halves are asserted, and the
 * second is the one that makes the message honest: the promise on screen is
 * "it will be sent when the connection returns", so the test reconnects and
 * checks the change actually arrives.
 */
test("an edit saved with no network is held, announced, and sent on reconnect", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");

  // The record exists before the outage — this is the edit path, and an edit
  // needs something to edit.
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name.id]: "Written at the depot" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await openTable(page, workspaceId, appId, tableId);

  await page
    .getByRole("button", { name: /quick edit/i })
    .first()
    .click();
  // The editor is a row in the table, and the page also has a search box — an
  // unscoped `getByRole("textbox")` finds the search box and fills that
  // instead, which looks like a save that lost its value.
  const row = page.locator("tr", { has: page.getByRole("button", { name: /^save$/i }) });
  await row.getByRole("textbox").first().fill("Corrected on a train");

  // Into the tunnel.
  await context.setOffline(true);
  await row.getByRole("button", { name: /^save$/i }).click();

  await expect(
    page.getByText(/not sent yet/i),
    "a paused write has to say so — silence is what this replaced",
  ).toBeVisible({ timeout: 15_000 });

  // Nothing was written, which is the honest state and worth pinning: the
  // message promises a later send, not a completed one.
  const duringOutage = await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`);
  const held = (await duringOutage.json()) as { data: Record<string, unknown> }[];
  expect(JSON.stringify(held[0]?.data)).toContain("Written at the depot");

  // Out of the tunnel. React Query resumes a paused mutation when the browser
  // reports itself back online, which is what makes the promise keepable.
  await context.setOffline(false);

  await expect
    .poll(
      async () => {
        const listed = await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`);
        const rows = (await listed.json()) as { data: Record<string, unknown> }[];
        return JSON.stringify(rows[0]?.data ?? {});
      },
      { timeout: 20_000, message: "the held edit should be sent once the connection returns" },
    )
    .toContain("Corrected on a train");

  await context.close();
});
