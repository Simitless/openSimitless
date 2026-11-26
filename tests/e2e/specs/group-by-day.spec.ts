import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { createField, entryPath, freshApp, openTable } from "./helpers";

/**
 * #399 — grouping a table by a date & time groups it by day, in the zone the
 * table is read in, under a heading that says the day.
 *
 * It grouped by the stored value, which for a date & time is an instant: one
 * group per row, headed by a UTC string on a different day from the cells
 * under it.
 */

/** The table's group headings: the full-width cells between its rows. */
const headings = (page: Page) => page.locator("tbody tr td[colspan]");

test("a table grouped by a date & time is grouped by day, in the zone it is read in", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");
  const when = await createField(api, workspaceId, appId, tableId, "datetime", "When");
  for (const [name, instant] of [
    ["Stand-up", "2026-08-05T02:30:00.000Z"], // 19:30 on the 4th in Vancouver
    ["Retro", "2026-08-05T02:45:00.000Z"], // 19:45 on the 4th
    ["Planning", "2026-08-06T18:00:00.000Z"], // 11:00 on the 6th
  ] as const) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [title.id]: name, [when.id]: instant } },
    });
    expect(created.status(), await created.text()).toBe(201);
  }

  const context = await browser.newContext({
    storageState: await api.storageState(),
    timezoneId: "America/Vancouver",
  });
  const page = await context.newPage();
  await openTable(page, workspaceId, appId);
  await expect(page.getByText("Stand-up")).toBeVisible({ timeout: 15_000 });

  await page.getByRole("button", { name: /^When/ }).first().click();
  await page
    .getByRole("button", { name: /Group by this field/ })
    .first()
    .click();

  // Two days, not three instants, in date order.
  await expect(headings(page)).toHaveText(["Aug 4, 2026", "Aug 6, 2026"]);

  // The table's clock decides whose day: in Tokyo the same rows are the 5th
  // and the 7th.
  await page.getByLabel("Time zone for displayed dates").selectOption("Asia/Tokyo");
  await expect(headings(page)).toHaveText(["Aug 5, 2026", "Aug 7, 2026"]);

  await context.close();
});
