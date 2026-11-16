import { request as pwRequest } from "@playwright/test";
import { expect, test } from "./fixtures";
import { API_BASE, createApp, createTable, createWorkspace, signUp } from "./helpers";

/**
 * Public addresses a person can read (B92): `/open/acme/crm` and
 * `/portal/acme/crm`, where there were two typed ids.
 *
 * Inside the app a name is resolved from lists the member's browser fetches
 * anyway (addresses.spec.ts). Out here the visitor has no session and no
 * lists, so the names come from a lookup anybody may ask — which makes the
 * interesting half of this spec what that lookup refuses to say.
 */

async function clinic() {
  const { api } = await signUp();
  // Unique per run: a workspace's slug is unique across the deployment.
  const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const workspace = await createWorkspace(api, `Clinic ${stamp}`);
  const application = await createApp(api, workspace.id, "Opening Hours");
  await createTable(api, workspace.id, application.id, "Hours");
  const appPath = `/api/workspaces/${workspace.id}/applications/${application.id}`;
  return {
    api,
    workspaceId: workspace.id,
    appId: application.id,
    workspaceSlug: workspace.slug,
    appPath,
  };
}

const anon = () => pwRequest.newContext({ baseURL: API_BASE });

test("an open app is reached by name, by a visitor with no session", async ({ browser }) => {
  const { api, workspaceId, appId, workspaceSlug, appPath } = await clinic();
  expect((await api.patch(appPath, { data: { open: true } })).ok()).toBeTruthy();

  // No storage state: nobody is signed in, and nothing has been fetched.
  const context = await browser.newContext();
  const page = await context.newPage();
  const readable = new RegExp(`/open/${workspaceSlug}/opening-hours$`);

  // The page must never be rendered with a name where it expects an id. It
  // was, for one frame after the lookup answered, and asked the API for the
  // workspace "clinic-…": a 500 in the server's log on every visit by name.
  const askedByName: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/api/") && !pathname.startsWith("/api/public-address/")) {
      if (pathname.includes(`/${workspaceSlug}/`)) askedByName.push(pathname);
    }
  });

  await page.goto(`/open/${workspaceSlug}/opening-hours`);
  await expect(page.getByRole("heading", { name: "Opening Hours" })).toBeVisible();
  await expect(page).toHaveURL(readable);

  // By ids — a link copied before today — and the bar catches up.
  await page.goto(`/open/${workspaceId}/${appId}`);
  await expect(page.getByRole("heading", { name: "Opening Hours" })).toBeVisible();
  await expect(page).toHaveURL(readable);

  // The pages under it keep the names.
  await page.goto(`/open/${workspaceSlug}/opening-hours/legal`);
  await expect(page).toHaveURL(new RegExp(`/open/${workspaceSlug}/opening-hours/legal$`));
  await expect(page.getByTestId("not-found")).toHaveCount(0);
  await page.waitForLoadState("networkidle");
  expect(askedByName).toEqual([]);

  await context.close();
});

test("the name of a private app tells a stranger nothing", async ({ browser }) => {
  const { api, workspaceId, appId, workspaceSlug, appPath } = await clinic();
  const stranger = await anon();
  const lookup = (workspaceRef: string, appRef: string) =>
    stranger.get(`/api/public-address/${workspaceRef}/${appRef}`);

  // Private: the same answer as an app that was never there, by name or id.
  const privateApp = await lookup(workspaceSlug, "opening-hours");
  const noSuchApp = await lookup(workspaceSlug, "no-such-app");
  const noSuchWorkspace = await lookup("no-such-workspace-anywhere", "opening-hours");
  for (const answer of [privateApp, noSuchApp, noSuchWorkspace, await lookup(workspaceId, appId)]) {
    expect(answer.status()).toBe(404);
  }
  expect(await privateApp.text()).toBe(await noSuchApp.text());
  expect(await privateApp.text()).toBe(await noSuchWorkspace.text());

  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`/open/${workspaceSlug}/opening-hours`);
  await expect(page.getByTestId("not-found")).toBeVisible();
  await context.close();

  // Opened, it answers — with the ids, and the names to show for them.
  expect((await api.patch(appPath, { data: { open: true } })).ok()).toBeTruthy();
  const found = await lookup(workspaceSlug, "opening-hours");
  expect(found.status()).toBe(200);
  expect(await found.json()).toEqual({
    workspaceId,
    workspaceSlug,
    appId,
    appSlug: "opening-hours",
  });
  expect(await (await lookup(workspaceId, appId)).json()).toMatchObject({
    appSlug: "opening-hours",
  });
});

test("a portal is reached by name, and a renamed app by the name it had", async ({ browser }) => {
  const { api, workspaceId, appId, workspaceSlug, appPath } = await clinic();
  expect(
    (await api.patch(appPath, { data: { config: { portalSignup: true } } })).ok(),
  ).toBeTruthy();

  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`/portal/${workspaceSlug}/opening-hours`);
  await expect(page.getByTestId("portal-app-name")).toHaveText("Opening Hours");
  await expect(page).toHaveURL(new RegExp(`/portal/${workspaceSlug}/opening-hours$`));

  // The link in a sign-in email is written in ids; it reads the same once open.
  await page.goto(`/portal/${workspaceId}/${appId}`);
  await expect(page.getByTestId("portal-app-name")).toHaveText("Opening Hours");
  await expect(page).toHaveURL(new RegExp(`/portal/${workspaceSlug}/opening-hours$`));

  // Renamed: the address on last year's poster still arrives, and is shown
  // as what the app is called now.
  expect((await api.patch(appPath, { data: { slug: "hours" } })).ok()).toBeTruthy();
  await page.goto(`/portal/${workspaceSlug}/opening-hours`);
  await expect(page.getByTestId("portal-app-name")).toHaveText("Opening Hours");
  await expect(page).toHaveURL(new RegExp(`/portal/${workspaceSlug}/hours$`));

  await context.close();
});

test("the link a maker copies from settings is the one in names", async ({ browser }) => {
  const { api, workspaceId, appId, workspaceSlug, appPath } = await clinic();
  expect((await api.patch(appPath, { data: { open: true } })).ok()).toBeTruthy();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}?edit=settings`);
  await expect(
    page.getByRole("link", { name: new RegExp(`/open/${workspaceSlug}/opening-hours$`) }),
  ).toBeVisible();
  await context.close();
});
