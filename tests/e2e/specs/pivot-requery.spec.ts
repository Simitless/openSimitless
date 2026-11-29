import { expect, test } from "./fixtures";
import { createField, entryPath, freshApp, openTable } from "./helpers";

/**
 * #410 — the pivot asks the server again when its question changes, and not
 * when the table around it merely re-renders.
 *
 * Every render of the table made a new `aggregate` function, and the pivot's
 * effect depended on it by accident, so a presence update, an edit elsewhere
 * or a toolbar click each sent a GROUP BY over the whole table. The same
 * accident was the only thing carrying a change of filter to the pivot, so
 * the test holds both: nothing extra for a re-render, and a new answer for a
 * new filter.
 */
test("the pivot asks again for a new filter, and not for an unrelated re-render", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const account = await createField(api, workspaceId, appId, tableId, "text", "Account");
  const amount = await createField(api, workspaceId, appId, tableId, "number", "Amount");
  for (const [name, value] of [
    ["cash", 100],
    ["cash", 200],
    ["fees", 12.5],
  ] as const) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [account.id]: name, [amount.id]: value } },
    });
    expect(created.status(), await created.text()).toBe(201);
  }
  const perspective = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives`,
    {
      data: {
        typeId: tableId,
        name: "Balance",
        viewKind: "pivot",
        config: {
          pivot: {
            rows: [{ fieldId: account.id }],
            measures: [{ fieldId: amount.id, fn: "sum" }],
          },
        },
      },
    },
  );
  expect(perspective.ok(), await perspective.text()).toBeTruthy();
  const { id: perspectiveId } = (await perspective.json()) as { id: string };

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  let asked = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.endsWith("/entries/aggregate")) asked++;
  });
  await openTable(page, workspaceId, appId, perspectiveId);
  const pivot = page.getByTestId("pivot-view");
  await expect(pivot.locator("tr").filter({ hasText: "fees" })).toBeVisible({ timeout: 15_000 });
  // Let the first answer settle: the count must stop moving before it is read.
  await expect.poll(() => asked, { timeout: 5_000 }).toBeGreaterThan(0);
  await page.waitForTimeout(500);
  const settled = asked;

  // Re-render the table without changing the question: the statistics panel
  // and the filter menu, each opened and closed.
  const stats = page.getByTitle("Statistics panels");
  const filterMenu = page.getByTitle("Filter — nested AND/OR conditions");
  for (const toggle of [stats, stats, filterMenu, filterMenu]) {
    await toggle.click();
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(500);
  expect(asked, "aggregate requests sent by re-renders alone").toBe(settled);

  // A filter is part of the question: the pivot asks again and answers it.
  await filterMenu.click();
  await page.getByRole("button", { name: "+ condition" }).click();
  await page.getByPlaceholder("value").fill("cash");
  await expect(pivot.locator("tr").filter({ hasText: "fees" })).toHaveCount(0);
  await expect(pivot.locator("tr").filter({ hasText: "cash" }).first()).toContainText("300");
  expect(asked).toBeGreaterThan(settled);

  await context.close();
});
