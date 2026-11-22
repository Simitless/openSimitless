import { expect, test } from "./fixtures";
import { createField, createTable, dataOf, entryPath, freshApp } from "./helpers";

/**
 * #390 — "every day at 9" is nine in the workspace, not nine wherever the
 * server happens to be.
 *
 * The scheduler handed the cron expression to croner with no zone, so it was
 * read in the server process's `TZ`: UTC on the shipped images, something else
 * on a self-hosted box. A workspace in Vancouver that wrote `0 9 * * *` got its
 * run at two in the morning.
 *
 * This waits for a real run. The schedule names a minute a little ahead *on
 * the workspace's clock*, in a zone half an hour off any whole-hour zone, so
 * the same digits read in UTC (or in any zone a test machine is likely to be
 * in) are a different moment entirely and nothing fires inside the wait.
 */

/** The wall clock `zone` shows at `at`. */
function wallIn(zone: string, at: Date): { hour: number; minute: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(at);
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return { hour: read("hour"), minute: read("minute") };
}

test("a scheduled workflow runs at the workspace's time, not the server's", async () => {
  // A run is up to a scan and a half away: the scheduler looks once a minute.
  test.setTimeout(240_000);

  const { api, workspaceId, appId, tableId } = await freshApp();
  await createField(api, workspaceId, appId, tableId, "text", "Name");
  const log = await createTable(api, workspaceId, appId, "Run log");
  const note = await createField(api, workspaceId, appId, log.id, "text", "Note");

  const zone = "Asia/Kolkata";
  const patched = await api.patch(`/api/workspaces/${workspaceId}`, {
    data: { defaultZone: zone },
  });
  expect(patched.status(), await patched.text()).toBe(200);

  // Two minutes ahead, on the minute, so the workflow exists well before the
  // scan that should fire it.
  const target = new Date(Math.ceil((Date.now() + 120_000) / 60_000) * 60_000);
  const { hour, minute } = wallIn(zone, target);

  const workflow = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/workflows`,
    {
      data: {
        name: "At a Kolkata minute",
        enabled: true,
        trigger: { kind: "schedule", cron: `${minute} ${hour} * * *` },
        actions: [{ kind: "createEntry", config: { typeId: log.id, data: { [note.id]: "ran" } } }],
      },
    },
  );
  expect(workflow.status(), await workflow.text()).toBe(201);

  const runs = async () =>
    (await (await api.get(`${entryPath(workspaceId, appId)}?typeId=${log.id}`)).json()) as {
      createdAt: string;
      data: Record<string, unknown>;
    }[];

  await expect
    .poll(async () => (await runs()).length, {
      // Until a scan and a half after the minute named.
      timeout: target.getTime() - Date.now() + 100_000,
      intervals: [5_000],
      message: `nothing ran at ${hour}:${String(minute).padStart(2, "0")} in ${zone}`,
    })
    .toBe(1);

  const [run] = await runs();
  expect(dataOf(run!)[note.id]).toBe("ran");
  // Not early: the scan that fired it is the first one at or after the minute.
  expect(new Date(run!.createdAt).getTime()).toBeGreaterThanOrEqual(target.getTime());
});

test("the schedule box says which zone its time is read in", async ({ browser }) => {
  const { api, workspaceId, appId } = await freshApp();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  const note = page.getByTestId("schedule-zone");

  // No zone on the workspace: the note says UTC, and why. This is the case a
  // maker most needs told, because that nine is probably not theirs.
  await page.goto(`/w/${workspaceId}/a/${appId}/workflows`);
  await page.getByRole("button", { name: /new workflow/i }).click();
  await page.getByTestId("workflow-trigger-kind").selectOption("schedule");
  await expect(note).toHaveText("Runs on UTC time: this workspace has no time zone set");

  const patched = await api.patch(`/api/workspaces/${workspaceId}`, {
    data: { defaultZone: "Asia/Kolkata" },
  });
  expect(patched.status(), await patched.text()).toBe(200);
  await page.reload();
  await page.getByRole("button", { name: /new workflow/i }).click();
  await page.getByTestId("workflow-trigger-kind").selectOption("schedule");
  await expect(note).toHaveText("Runs on Asia/Kolkata time");

  // Not shown for a trigger that has no schedule.
  await page.getByTestId("workflow-trigger-kind").selectOption("manual");
  await expect(note).toHaveCount(0);
});
