import type { APIRequestContext } from "@playwright/test";
import { expect, test } from "./fixtures";
import { createField, entryPath, freshApp, openTable } from "./helpers";

/**
 * #400 — a date & time pinned to a zone lands on the day that zone shows, in
 * the calendar, the agenda and the gantt as in its own cell.
 *
 * A pinned column means its zone for everybody (B35): its cell, a filter on
 * it, a dashboard's buckets and a period lock (B115) all read it there. These
 * three views read the view's display zone instead, so a posting at 11:30 on
 * 5 August in Tokyo sat on the 4th for a reader in Vancouver, under a cell
 * that said the 5th.
 */
const START = "2026-08-05T02:30:00.000Z"; // 11:30 on the 5th in Tokyo; 19:30 on the 4th in Vancouver
const END = "2026-08-05T03:30:00.000Z";

async function pinnedApp() {
  const made = await freshApp();
  const { api, workspaceId, appId, tableId } = made;
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");
  const starts = await createField(api, workspaceId, appId, tableId, "datetime", "Starts", {
    zone: "Asia/Tokyo",
  });
  const ends = await createField(api, workspaceId, appId, tableId, "datetime", "Ends", {
    zone: "Asia/Tokyo",
  });
  const created = await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: tableId,
      data: { [title.id]: "Tokyo posting", [starts.id]: START, [ends.id]: END },
    },
  });
  expect(created.status(), await created.text()).toBe(201);
  const view = async (viewKind: string, config: Record<string, unknown>) => {
    const response = await (api as APIRequestContext).post(
      `/api/workspaces/${workspaceId}/applications/${appId}/perspectives`,
      { data: { typeId: tableId, name: viewKind, viewKind, config } },
    );
    expect(response.ok(), await response.text()).toBeTruthy();
    return ((await response.json()) as { id: string }).id;
  };
  return { ...made, starts, ends, view };
}

test("the calendar, agenda and gantt read a pinned field in its own zone", async ({ browser }) => {
  const app = await pinnedApp();
  const calendar = await app.view("calendar", { dateFieldId: app.starts.id, openAtRecent: true });
  const agenda = await app.view("agenda", { dateFieldId: app.starts.id });
  const gantt = await app.view("gant", { startFieldId: app.starts.id, endFieldId: app.ends.id });

  const context = await browser.newContext({
    storageState: await app.api.storageState(),
    timezoneId: "America/Vancouver",
  });
  const page = await context.newPage();

  // Calendar: the posting is in the cell for the 5th.
  await openTable(page, app.workspaceId, app.appId, calendar);
  const chip = page.getByRole("button", { name: "Tokyo posting" });
  await expect(chip).toBeVisible({ timeout: 15_000 });
  const dayCell = page.locator("div.min-h-20", { has: chip });
  await expect(dayCell.locator("div").first()).toHaveText("5");

  // Agenda: under Wednesday the 5th, at Tokyo's 11:30.
  await openTable(page, app.workspaceId, app.appId, agenda);
  const section = page.locator("section", { hasText: "Tokyo posting" });
  await expect(section.locator("h4")).toHaveText(/August 5, 2026/);
  await expect(section.locator("li")).toContainText("11:30");

  // Gantt: the bar runs on the 5th.
  await openTable(page, app.workspaceId, app.appId, gantt);
  const bar = page.locator("button[title*='→']");
  await expect(bar).toHaveAttribute("title", "Aug 5, 2026 → Aug 5, 2026");

  await context.close();
});
