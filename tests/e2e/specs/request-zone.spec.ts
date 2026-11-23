import type { Page, Request } from "@playwright/test";
import { expect, test } from "./fixtures";
import { createField, entryPath, freshApp, openTable } from "./helpers";

/**
 * #398 — the 🌐 switcher moves one table's clock, not the whole tab's.
 *
 * The switcher used to write a module-level zone in `api.ts` that every later
 * request carried as `X-Time-Zone`, and nothing set it back. Switch a table to
 * Tokyo, leave it, and the tab went on asking in Tokyo: a dashboard bucketed
 * Tokyo's days, an import read its wall clocks in Tokyo, and a workspace made
 * next was stored as Tokyo's (B107), so every record made in it with nobody
 * watching was dated by Tokyo's calendar.
 *
 * The browser is in Vancouver; the record sits on the 4th there and the 5th in
 * Tokyo, so a day bucket says which clock answered.
 */
const INSTANT = "2026-08-05T02:30:00.000Z"; // 19:30 on the 4th in Vancouver, 11:30 on the 5th in Tokyo
const READER = "America/Vancouver";

const zoneOf = (request: Request) => request.headers()["x-time-zone"];

async function switchTo(page: Page, zone: string): Promise<void> {
  await page.getByLabel("Time zone for displayed dates").selectOption(zone);
}

test("a zone switched in one table stays in that table", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const when = await createField(api, workspaceId, appId, tableId, "datetime", "When");
  const label = await createField(api, workspaceId, appId, tableId, "text", "Label");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [label.id]: "evening", [when.id]: INSTANT } },
  });
  expect(created.status(), await created.text()).toBe(201);

  const context = await browser.newContext({
    storageState: await api.storageState(),
    timezoneId: READER,
  });
  const page = await context.newPage();
  await openTable(page, workspaceId, appId);
  await expect(page.getByText("evening", { exact: true })).toBeVisible({ timeout: 15_000 });

  // The table itself asks again, in Tokyo: the switcher still moves the
  // question, not just the rendering (B35 P2).
  const asked = page.waitForRequest(
    (request) =>
      request.url().includes("/entries") &&
      request.method() === "GET" &&
      zoneOf(request) === "Asia/Tokyo",
  );
  await switchTo(page, "Asia/Tokyo");
  await asked;

  // Leave the table without reloading the page: a reload would reset a
  // module-level zone and hide exactly what this is about.
  const after: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/api/"))
      after.push(`${request.method()} ${new URL(request.url()).pathname} → ${zoneOf(request)}`);
  });
  await page.getByRole("link", { name: "⌂" }).click();
  const name = `Made after a switch ${Date.now()}`;
  await page.getByPlaceholder("New workspace name").fill(name);
  await page.getByRole("button", { name: "Create", exact: true }).click();

  await expect
    .poll(async () => {
      const list = (await (await api.get("/api/workspaces")).json()) as {
        name: string;
        settings?: { defaultZone?: string } | null;
      }[];
      return list.find((workspace) => workspace.name === name)?.settings?.defaultZone ?? "missing";
    })
    .toBe(READER);
  expect(after.filter((line) => line.endsWith("Asia/Tokyo"))).toEqual([]);

  await context.close();
});

test("a pivot asks again when its zone is switched", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const when = await createField(api, workspaceId, appId, tableId, "datetime", "When");
  const amount = await createField(api, workspaceId, appId, tableId, "number", "Amount");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [when.id]: INSTANT, [amount.id]: 7 } },
  });
  expect(created.status(), await created.text()).toBe(201);
  const perspective = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives`,
    {
      data: {
        typeId: tableId,
        name: "By day",
        viewKind: "pivot",
        config: {
          pivot: {
            rows: [{ fieldId: when.id, bucket: "day" }],
            measures: [{ fieldId: amount.id, fn: "sum" }],
          },
        },
      },
    },
  );
  expect(perspective.ok(), await perspective.text()).toBeTruthy();
  const { id: perspectiveId } = (await perspective.json()) as { id: string };

  const context = await browser.newContext({
    storageState: await api.storageState(),
    timezoneId: READER,
  });
  const page = await context.newPage();
  await openTable(page, workspaceId, appId, perspectiveId);
  const pivot = page.getByTestId("pivot-view");
  await expect(pivot).toContainText("2026-08-04");

  await switchTo(page, "Asia/Tokyo");
  // The same record, on Tokyo's calendar. Before, the pivot kept the
  // Vancouver answer under a switcher that said Tokyo.
  await expect(pivot).toContainText("2026-08-05");
  await expect(pivot).not.toContainText("2026-08-04");

  await context.close();
});
