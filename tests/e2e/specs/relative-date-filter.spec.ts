import { expect, test } from "./fixtures";
import { createField, entryPath, freshApp, openTable } from "./helpers";

/**
 * B161 — "overdue" as a saved filter: a day counted from today, picked in the
 * filter builder and worked out by the server each time it is asked.
 */
test("a filter on a date can be counted from today", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Invoice");
  const due = await createField(api, workspaceId, appId, tableId, "date", "Due");
  // Ten days either side, so no time zone and no midnight can move an answer.
  const inDays = (days: number) =>
    new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
  for (const [label, days] of [
    ["long overdue", -40],
    ["just overdue", -10],
    ["not due yet", 10],
  ] as const) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [name.id]: label, [due.id]: inDays(days) } },
    });
    expect(created.status(), await created.text()).toBe(201);
  }

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await openTable(page, workspaceId, appId);
  const row = (label: string) => page.getByRole("row").filter({ hasText: label });
  await expect(row("not due yet")).toBeVisible({ timeout: 15_000 });

  await page.getByTitle("Filter — nested AND/OR conditions").click();
  await page.getByRole("button", { name: "+ condition" }).click();
  const selects = page.locator("select");
  await selects
    .filter({ has: page.locator("option", { hasText: "Invoice" }) })
    .last()
    .selectOption({ label: "Due" });
  await selects
    .filter({ has: page.locator('option[value="gte"]') })
    .last()
    .selectOption("lt");
  await page.getByLabel("Which day").selectOption("today");
  await expect(row("not due yet")).toHaveCount(0);
  await expect(row("just overdue")).toBeVisible();
  await expect(row("long overdue")).toBeVisible();

  await page.getByLabel("Which day").selectOption("ago");
  await page.getByLabel("Number of days").fill("30");
  await expect(row("just overdue")).toHaveCount(0);
  await expect(row("long overdue")).toBeVisible();

  await context.close();
});
