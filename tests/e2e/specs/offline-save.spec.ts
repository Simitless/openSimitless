import { expect, test } from "@playwright/test";
import { createField, entryPath, freshApp, openTable } from "./helpers";

/**
 * Pressing Save with no network says something, and the record still lands.
 *
 * The PWA has had an offline read cache and a banner since backlog #10 — "some
 * data may be out of date" — which is about *reading* and says nothing about
 * the case that costs somebody their work. What a write did offline was worse
 * than an unhelpful message: React Query's default `networkMode: "online"`
 * **pauses** a mutation rather than attempting it, so there was no request, no
 * error, and nothing at all on screen. Press Save, watch nothing happen, and
 * have no way to tell whether the record exists.
 *
 * Playwright takes the context genuinely offline, so this is the real
 * condition rather than a stubbed rejection. Both halves are asserted, and the
 * second is the one that makes the message honest: the promise on screen is
 * "it will be sent when the connection returns", so the test reconnects and
 * checks the record actually arrives.
 */
test("a record saved with no network is held, announced, and sent on reconnect", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await openTable(page, workspaceId, appId, tableId);

  await page.getByRole("button", { name: /new entry/i }).click();
  // The new-record form is a row in the table, and the page also has a search
  // box — an unscoped `getByRole("textbox")` finds the search box and fills
  // that instead, which looks like a save of an empty record.
  const row = page.locator("tr", { has: page.getByRole("button", { name: /^save$/i }) });
  await row.getByRole("textbox").first().fill("Written on a train");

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
  expect(((await duringOutage.json()) as unknown[]).length).toBe(0);

  // Out of the tunnel. React Query resumes a paused mutation when the browser
  // reports itself back online, which is what makes the promise keepable.
  await context.setOffline(false);

  await expect
    .poll(
      async () => {
        const listed = await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`);
        return ((await listed.json()) as unknown[]).length;
      },
      { timeout: 20_000, message: "the held write should be sent once the connection returns" },
    )
    .toBe(1);

  const rows = (await (
    await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`)
  ).json()) as { data: Record<string, { value?: unknown } | unknown> }[];
  const written = rows[0]?.data?.[name.id] as { value?: unknown } | undefined;
  expect(written?.value ?? written).toBe("Written on a train");

  await context.close();
});
