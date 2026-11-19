import { type Browser, expect, test } from "@playwright/test";
import { createField, freshApp } from "./helpers";

/**
 * B99 — a table used to be drawn before it was known which saved view to draw
 * it with, and drawn again when that was known. The second drawing was a new
 * table: whatever had been done to the first — a form opened, a search typed —
 * went with it.
 *
 * On a fast connection the gap is a few dozen milliseconds and nobody gets a
 * click in. On a slow one it is as long as the saved views take to arrive.
 */
async function tableWithSavedView(browser: Browser) {
  const { api, workspaceId, appId, tableId } = await freshApp();
  await createField(api, workspaceId, appId, tableId, "text", "Name");
  const perspective = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives`,
    { data: { typeId: tableId, name: "All", viewKind: "table", config: {} } },
  );
  const { id: perspectiveId } = (await perspective.json()) as { id: string };
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  return {
    context,
    page,
    home: `/w/${workspaceId}/a/${appId}`,
    address: `/w/${workspaceId}/a/${appId}/t/${tableId}?ppv=${perspectiveId}`,
  };
}

test("a table is drawn once, with the saved view its address names", async ({ browser }) => {
  const { context, page, address } = await tableWithSavedView(browser);

  // Counted in the document rather than in the component: a drawing is a
  // "New entry" button arriving, whatever put it there.
  await page.addInitScript(() => {
    const counter = window as unknown as { drawn: number };
    counter.drawn = 0;
    new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (!(node instanceof Element)) continue;
          const buttons = [
            ...(node.matches("button") ? [node] : []),
            ...node.querySelectorAll("button"),
          ];
          counter.drawn += buttons.filter((button) =>
            /^new entry$/i.test(button.textContent?.trim() ?? ""),
          ).length;
        }
      }
    }).observe(document, { childList: true, subtree: true });
  });

  await page.goto(address);
  await expect(page.getByRole("button", { name: /new entry/i })).toBeVisible();
  // The saved view is the one in force — the moment the second drawing used
  // to happen.
  await expect(page.getByRole("button", { name: /🔭\s*All/ })).toBeVisible();

  expect(await page.evaluate(() => (window as unknown as { drawn: number }).drawn)).toBe(1);
  await context.close();
});

test("what somebody starts as soon as a table appears is still there when its saved views arrive", async ({
  browser,
}) => {
  const { context, page, address } = await tableWithSavedView(browser);

  // A slow connection, for the one request that decides the view.
  await page.route("**/applications/*/perspectives*", async (route) => {
    if (route.request().method() === "GET") await new Promise((done) => setTimeout(done, 1500));
    await route.continue();
  });

  await page.goto(address);
  await page.getByRole("button", { name: /new entry/i }).click();
  await page.getByLabel(/^Name/).fill("Typed straight away");

  await expect(page.getByRole("button", { name: /🔭\s*All/ })).toBeVisible();
  await expect(page.getByLabel(/^Name/)).toHaveValue("Typed straight away");
  await context.close();
});

/**
 * Waiting for the saved views must not become waiting forever. Two ways they
 * can fail to come, and the table is drawn without them in both.
 */
test("a table opened with no connection is drawn without its saved views", async ({ browser }) => {
  const { context, page, home } = await tableWithSavedView(browser);
  await page.goto(home);
  const link = page.getByRole("link", { name: /^🗂/ }).first();
  await expect(link).toBeVisible();

  await context.setOffline(true);
  await link.click();

  // Offline is where a record gets captured (B77), and the form is the way in.
  await page.getByRole("button", { name: /new entry/i }).click();
  await expect(page.getByLabel(/^Name/)).toBeVisible();
  await context.close();
});

test("a table whose saved views cannot be read is drawn without them", async ({ browser }) => {
  const { context, page, address } = await tableWithSavedView(browser);
  await page.route("**/applications/*/perspectives*", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ status: 500, body: "{}" })
      : route.continue(),
  );

  await page.goto(address);
  // After the request's own retries, which is a few seconds.
  await expect(page.getByRole("button", { name: /new entry/i })).toBeVisible({ timeout: 30_000 });
  await context.close();
});
