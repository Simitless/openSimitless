import { expect, test } from "@playwright/test";
import { createApp, createField, createTable, createWorkspace, entryPath, signUp } from "./helpers";

/**
 * B32 — the account-activity panel.
 *
 * The activity log already existed; only platform admins could read it, which
 * is backwards for the person it is about. "Was that me?" is a question you ask
 * about your own account, and the answer has to be strictly your own rows.
 */

type Activity = {
  id: string;
  kind: string;
  at: string;
  workspaceId: string | null;
  workspaceName: string | null;
};

const activityOf = async (who: Awaited<ReturnType<typeof signUp>>, query = "") =>
  (await (await who.api.get(`/api/me/activity${query}`)).json()) as Activity[];

/**
 * Do something the log actually records. Creating a workspace, app or table is
 * not logged today — `entry.created` is — so the tests act through that rather
 * than asserting against actions nobody writes.
 */
async function makeEntries(who: Awaited<ReturnType<typeof signUp>>, count: number) {
  const workspace = await createWorkspace(who.api);
  const app = await createApp(who.api, workspace.id);
  const table = await createTable(who.api, workspace.id, app.id, "Widgets");
  const title = await createField(who.api, workspace.id, app.id, table.id, "text", "Title");
  for (let index = 0; index < count; index += 1) {
    const created = await who.api.post(entryPath(workspace.id, app.id), {
      data: { typeId: table.id, data: { [title.id]: `row ${index}` } },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
  }
  return workspace;
}

test("my own actions are recorded, newest first, with the workspace they happened in", async () => {
  const me = await signUp();
  const workspace = await makeEntries(me, 1);

  const rows = await activityOf(me);
  expect(rows.length, "doing things left a trail").toBeGreaterThan(0);
  expect(rows.every((row) => typeof row.kind === "string" && row.kind !== "")).toBeTruthy();

  // Newest first, so the thing you just did is the thing you are looking for.
  const times = rows.map((row) => new Date(row.at).getTime());
  expect([...times].sort((a, b) => b - a)).toEqual(times);

  // Workspace-scoped actions name their workspace.
  const scoped = rows.find((row) => row.workspaceId === workspace.id);
  expect(scoped?.workspaceName).toBe(workspace.name);
});

test("somebody else's actions are never in my list", async () => {
  const me = await signUp();
  const other = await signUp();

  const theirWorkspace = await makeEntries(other, 1);

  // I have done nothing in their workspace, so nothing of theirs is mine.
  const mine = await activityOf(me);
  expect(mine.every((row) => row.workspaceId !== theirWorkspace.id)).toBeTruthy();

  // And their own list is not empty, so the check above is not passing merely
  // because nothing was recorded at all.
  expect((await activityOf(other)).length).toBeGreaterThan(0);
});

test("the limit is honoured and bounded", async () => {
  const me = await signUp();
  await makeEntries(me, 3);

  expect((await activityOf(me, "?limit=2")).length).toBeLessThanOrEqual(2);
  // Nonsense is clamped rather than trusted: a huge limit must not become a
  // way to pull the whole table in one request.
  expect((await activityOf(me, "?limit=99999")).length).toBeLessThanOrEqual(200);
  expect((await activityOf(me, "?limit=notanumber")).length).toBeGreaterThan(0);
});

test("the account page shows the panel", async ({ browser }) => {
  const me = await signUp();
  const workspace = await makeEntries(me, 1);

  const context = await browser.newContext({ storageState: await me.api.storageState() });
  const page = await context.newPage();
  await page.goto("/account");

  await expect(page.getByRole("heading", { name: "Recent activity" })).toBeVisible();
  const list = page.getByTestId("activity-list");
  await expect(list).toBeVisible();
  await expect(list.locator("li")).not.toHaveCount(0);
  await expect(list).toContainText(workspace.name);

  await context.close();
});
