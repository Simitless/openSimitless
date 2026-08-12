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
  // Two fields, and the lock lands on the SECOND: the colleague's form
  // autofocuses the first field, which (correctly) claims its lock for them —
  // an acquire against a held field publishes nothing, and this spec would
  // silently be testing the refusal path instead of the fan-out.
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

  // …while the owner's lock arrives through :3002. Same account, same
  // cookie jar — the two instances share one database.
  const lockUrl =
    `${API_BASE_S3}/api/workspaces/${workspaceId}/applications/${appId}` +
    `/entries/${entryId}/fields/${beta.id}/lock?typeId=${tableId}`;
  const acquired = await api.post(lockUrl, { data: {} });
  expect(acquired.ok(), await acquired.text()).toBeTruthy();

  // Well under the 25s poll: this is the Redis push or nothing.
  await expect(betaBlock.getByTestId("field-locked")).toBeVisible({ timeout: 10_000 });

  const released = await api.delete(lockUrl);
  expect(released.ok(), await released.text()).toBeTruthy();
  await expect(betaBlock.getByTestId("field-locked")).toHaveCount(0, { timeout: 10_000 });

  await context.close();
});
