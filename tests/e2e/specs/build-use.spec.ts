import { asShipped, expect, test } from "./fixtures";
import {
  addMember,
  createApp,
  createField,
  createTable,
  createWorkspace,
  freshApp,
  signUp,
} from "./helpers";

/**
 * Using an app and building it (apps/web/src/buildMode.ts, access.ts).
 *
 * Every other spec runs with build mode on by default (fixtures.ts), because
 * every other spec is the builder. This one is about the default itself, so
 * each context here is `asShipped`: it sees what a person sees.
 *
 * The rule under test: an app opens in **use** — its tables, pages and
 * dashboards, and nothing that changes it. Somebody allowed to build gets one
 * button that brings the rest; somebody who is not gets no button, on any
 * screen. The exception is an app with nothing in it, which opens in build.
 */

const BUILD_ONLY = [/New data type name/i];
const BUILD_ONLY_BUTTONS = [/Schema/, /Settings/, /Documents/, /Email/];

test("the person who built it lands in use, and Edit app is one press away", async ({
  browser,
}) => {
  const { api, workspaceId, appId } = await freshApp();
  const context = await browser.newContext({ storageState: await api.storageState() });
  await asShipped(context);
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}`);

  const nav = page.getByRole("navigation", { name: /data types/i });
  const toggle = page.getByTestId("build-toggle");
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByTestId("build-banner")).toHaveCount(0);
  for (const placeholder of BUILD_ONLY)
    await expect(nav.getByPlaceholder(placeholder)).toHaveCount(0);
  for (const name of BUILD_ONLY_BUTTONS)
    await expect(nav.getByRole("button", { name })).toHaveCount(0);
  await expect(page.getByTestId("crumb-app-menu")).toHaveCount(0);
  await expect(page.getByTestId("export-zip")).toHaveCount(0);

  // The one build control use mode keeps: a table with no fields cannot be
  // used at all, so the person who can fix that is offered the way to.
  await nav.getByRole("button", { name: /^🗂/ }).first().click();
  await expect(page.getByTestId("empty-table-add-field")).toBeVisible();

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("build-banner")).toBeVisible();
  for (const placeholder of BUILD_ONLY)
    await expect(nav.getByPlaceholder(placeholder)).toBeVisible();
  for (const name of BUILD_ONLY_BUTTONS)
    await expect(nav.getByRole("button", { name })).toBeVisible();
  await expect(page.getByTestId("crumb-app-menu")).toBeVisible();

  // Building lasts: a reload, and a move to another screen of the same app.
  await page.reload();
  await expect(page.getByTestId("build-banner")).toBeVisible();
  await page.goto(`/w/${workspaceId}/a/${appId}/dashboards`);
  await expect(page.getByPlaceholder("New dashboard")).toBeVisible();

  // …and Done there is Done everywhere.
  await page.getByTestId("build-toggle").click();
  await expect(page.getByPlaceholder("New dashboard")).toHaveCount(0);
  await page.goto(`/w/${workspaceId}/a/${appId}`);
  await expect(page.getByTestId("build-toggle")).toHaveAttribute("aria-pressed", "false");

  await context.close();
});

test("an app with nothing in it opens in build — there is nothing to use", async ({ browser }) => {
  const { api } = await signUp();
  const workspace = await createWorkspace(api);
  const application = await createApp(api, workspace.id);
  const context = await browser.newContext({ storageState: await api.storageState() });
  await asShipped(context);
  const page = await context.newPage();

  await page.goto(`/w/${workspace.id}/a/${application.id}`);
  await expect(page.getByTestId("build-banner")).toBeVisible();
  await expect(page.getByPlaceholder(/New data type name/i)).toBeVisible();

  // Not stored: once there is a table, it opens in use like any other app.
  await createTable(api, workspace.id, application.id, "Orders");
  await page.reload();
  await expect(page.getByTestId("build-toggle")).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByTestId("build-banner")).toHaveCount(0);

  await context.close();
});

test("a link to a build panel switches a builder into build, and opens nothing for anyone else", async ({
  browser,
}) => {
  const { api, workspaceId, appId } = await freshApp();
  const member = await addMember(api, workspaceId, "member");

  const builder = await browser.newContext({ storageState: await api.storageState() });
  await asShipped(builder);
  const builderPage = await builder.newPage();
  await builderPage.goto(`/w/${workspaceId}/a/${appId}?edit=schema`);
  await expect(builderPage.getByTestId("edit-drawer")).toBeVisible();
  await expect(builderPage.getByTestId("build-banner")).toBeVisible();
  await builder.close();

  const visitor = await browser.newContext({ storageState: await member.api.storageState() });
  await asShipped(visitor);
  const visitorPage = await visitor.newPage();
  await visitorPage.goto(`/w/${workspaceId}/a/${appId}?edit=schema`);
  await expect(visitorPage.getByRole("navigation", { name: /data types/i })).toBeVisible();
  await expect(visitorPage.getByTestId("edit-drawer")).toHaveCount(0);
  await visitor.close();
});

test("a member is offered the app, and nothing that changes it — on any screen", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  // A table needs a field before anybody can enter a record in it.
  await createField(api, workspaceId, appId, tableId, "text", "Name");
  const member = await addMember(api, workspaceId, "member");
  const context = await browser.newContext({ storageState: await member.api.storageState() });
  // Deliberately NOT asShipped: with the suite's build-by-default still on, a
  // member must see exactly the same thing. The switch reveals controls to
  // people who may use them; it is not what withholds them from the rest.
  const page = await context.newPage();

  await page.goto(`/w/${workspaceId}/a/${appId}`);
  const nav = page.getByRole("navigation", { name: /data types/i });
  await expect(nav).toBeVisible();
  await expect(page.getByTestId("build-toggle")).toHaveCount(0);
  await expect(page.getByTestId("build-banner")).toHaveCount(0);
  for (const placeholder of BUILD_ONLY)
    await expect(nav.getByPlaceholder(placeholder)).toHaveCount(0);
  for (const name of BUILD_ONLY_BUTTONS)
    await expect(nav.getByRole("button", { name })).toHaveCount(0);

  // They can still do the thing they came for.
  await nav.getByRole("button", { name: /^🗂/ }).first().click();
  await expect(page.getByRole("button", { name: "New entry" })).toBeVisible();

  // The workspace screen: the apps, and no way offered to make one.
  await page.goto(`/w/${workspaceId}`);
  await expect(page.getByRole("heading", { name: /apps/i })).toBeVisible();
  await expect(page.getByPlaceholder(/New app name/i)).toHaveCount(0);
  await expect(page.getByTestId("import-v1")).toHaveCount(0);
  await expect(page.getByText(/Start from a template/i)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Settings" })).toHaveCount(0);

  // Dashboards: to look at, not to change.
  await page.goto(`/w/${workspaceId}/a/${appId}/dashboards`);
  await expect(page.getByRole("heading", { name: "Dashboards" })).toBeVisible();
  await expect(page.getByPlaceholder("New dashboard")).toHaveCount(0);

  await context.close();
});

test("what a member may do is asked of the server, and is what the roles say", async () => {
  const { api, workspaceId } = await freshApp();
  const member = await addMember(api, workspaceId, "member");

  const owner = (await (await api.get(`/api/workspaces/${workspaceId}/access`)).json()) as {
    role: string;
    capabilities: string[];
  };
  expect(owner.role).toBe("owner");
  expect(owner.capabilities).toContain("schema.edit");

  const theirs = (await (await member.api.get(`/api/workspaces/${workspaceId}/access`)).json()) as {
    role: string;
    capabilities: string[];
  };
  expect(theirs.role).toBe("member");
  expect(theirs.capabilities).toContain("data.edit");
  expect(theirs.capabilities).not.toContain("schema.edit");
  expect(theirs.capabilities).not.toContain("workspace.createApp");

  // Somebody outside the workspace is told nothing about it.
  const stranger = await signUp();
  expect((await stranger.api.get(`/api/workspaces/${workspaceId}/access`)).status()).toBe(403);
});
