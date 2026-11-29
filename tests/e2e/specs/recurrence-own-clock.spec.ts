import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { createField, dataOf, entryPath, freshApp, openTable } from "./helpers";

/**
 * #394 and #395 — a recurring event repeats on its own clock, and a monthly
 * one on the 31st takes the last day of a shorter month.
 *
 * The agenda expanded every rule in the reader's zone. A daily 09:00 in Los
 * Angeles, read in Kolkata, stayed at 16:00Z after Los Angeles put its clocks
 * back on 1 November: 08:00 there, 21:30 on the reader's screen when it
 * should have moved to 22:30. And 31 October monthly went to "31 November",
 * which is 1 December, and stayed on the 1st.
 */
/** 09:00 in Los Angeles on 30 October 2026 (PDT, UTC-7). */
const STAND_UP = { start: "2026-10-30T16:00:00.000Z", end: "2026-10-30T16:15:00.000Z" };
/** 17:00 UTC on 31 October 2026. */
const MONTH_END = { start: "2026-10-31T17:00:00.000Z", end: "2026-10-31T18:00:00.000Z" };

/** The agenda's line for `title` under the day whose heading matches `day`. */
const line = (page: Page, day: RegExp, title: string) =>
  page.locator("section", { has: page.locator("h4", { hasText: day }) }).locator("li", {
    hasText: title,
  });

test("a recurring event keeps its own clock, and the 31st falls on a short month's last day", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");
  const when = await createField(api, workspaceId, appId, tableId, "startend", "When");

  // Written from Los Angeles: the rule records that it repeats there.
  const standUp = await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: tableId,
      data: { [title.id]: "Stand-up", [when.id]: { ...STAND_UP, recurrence: { freq: "daily" } } },
    },
    headers: { "x-time-zone": "America/Los_Angeles" },
  });
  expect(standUp.status(), await standUp.text()).toBe(201);
  const stored = dataOf((await standUp.json()) as { data: Record<string, unknown> })[when.id] as {
    recurrence: { zone?: string };
  };
  expect(stored.recurrence.zone).toBe("America/Los_Angeles");

  const monthEnd = await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: tableId,
      data: {
        [title.id]: "Month end",
        [when.id]: { ...MONTH_END, recurrence: { freq: "monthly" } },
      },
    },
    headers: { "x-time-zone": "UTC" },
  });
  expect(monthEnd.status(), await monthEnd.text()).toBe(201);

  const agenda = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives`,
    {
      data: {
        typeId: tableId,
        name: "agenda",
        viewKind: "agenda",
        config: { dateFieldId: when.id },
      },
    },
  );
  expect(agenda.ok(), await agenda.text()).toBeTruthy();
  const agendaId = ((await agenda.json()) as { id: string }).id;

  // Read from Kolkata (UTC+5:30, no change of clocks), on 29 October.
  const context = await browser.newContext({
    storageState: await api.storageState(),
    timezoneId: "Asia/Kolkata",
    locale: "en-US",
  });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date("2026-10-29T12:00:00Z"));
  await openTable(page, workspaceId, appId, agendaId);
  await expect(line(page, /October 30, 2026/, "Stand-up")).toBeVisible({ timeout: 15_000 });

  // 09:00 in Los Angeles is 21:30 here before its clocks go back, 22:30 after.
  await expect(line(page, /October 31, 2026/, "Stand-up")).toContainText("21:30");
  await expect(line(page, /November 1, 2026/, "Stand-up")).toContainText("22:30");
  await expect(line(page, /November 2, 2026/, "Stand-up")).toContainText("22:30");

  // The 31st, then November's last day, then the 31st again.
  await expect(line(page, /October 31, 2026/, "Month end")).toContainText("22:30");
  await expect(line(page, /November 30, 2026/, "Month end")).toBeVisible();
  await expect(line(page, /December 31, 2026/, "Month end")).toBeVisible();
  await expect(line(page, /December 1, 2026/, "Month end")).toHaveCount(0);

  await context.close();
});
