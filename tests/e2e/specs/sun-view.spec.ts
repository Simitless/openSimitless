import { expect, test } from "./fixtures";
import {
  addMember,
  createApp,
  createField,
  createTable,
  createWorkspace,
  entryPath,
  signUp,
} from "./helpers";

/**
 * The sun app view (plugins/app-views/src/sun.tsx): the legacy scene of the
 * tables in the sky, the app's book on the horizon, and workflows and
 * dashboards on the land, restored after the reboot had reduced it to a ring
 * of tiles. What a browser shows and a unit test cannot: that the scene is
 * drawn on a wide screen and the tiles on a narrow one, that the sky pages
 * through tables three at a time as legacy did, and that every place in it
 * is a link that goes where it says.
 */

async function library() {
  const { api } = await signUp();
  const workspace = await createWorkspace(api);
  const application = await createApp(api, workspace.id, "Library");
  const tables: Record<string, string> = {};
  for (const name of ["Books", "Authors", "Loans", "Members"]) {
    tables[name] = (await createTable(api, workspace.id, application.id, name)).id;
    // A table with no field has no list to open a form in.
    await createField(api, workspace.id, application.id, tables[name], "text", "Name");
  }
  const set = await api.patch(`/api/workspaces/${workspace.id}/applications/${application.id}`, {
    data: { mainView: { kind: "sun", config: {} } },
  });
  expect(set.ok(), await set.text()).toBeTruthy();
  return { api, workspaceId: workspace.id, appId: application.id, tables };
}

test("the sun view draws the legacy scene and pages its tables in threes", async ({ browser }) => {
  const { api, workspaceId, appId } = await library();
  const context = await browser.newContext({
    storageState: await api.storageState(),
    viewport: { width: 1440, height: 1000 },
  });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}`);
  const tour = page.getByRole("button", { name: /got it/i });
  if (await tour.isVisible().catch(() => false)) await tour.click();

  const scene = page.getByTestId("sun-scene");
  await expect(scene).toBeVisible();
  await expect(scene.getByTestId("sun-book")).toContainText("Library");
  await expect(scene.getByText("Data structuring and input space")).toBeVisible();
  await expect(scene.getByText("Data analysis and exploitation space")).toBeVisible();

  // Four tables: the first three in the sky, the fourth one page on.
  await expect(scene.getByTestId("sun-pile")).toHaveCount(3);
  await expect(scene.getByRole("button", { name: /previous tables/i })).toHaveCount(0);
  await scene.getByRole("button", { name: /next tables/i }).click();
  await expect(scene.getByTestId("sun-pile")).toHaveCount(1);
  await expect(scene.getByRole("link", { name: "Members", exact: true })).toBeVisible();
  await scene.getByRole("button", { name: /previous tables/i }).click();
  await expect(scene.getByTestId("sun-pile")).toHaveCount(3);

  // The land's two places are links to their screens.
  await expect(scene.getByRole("link", { name: /Workflows/ })).toHaveAttribute(
    "href",
    /\/workflows$/,
  );
  await expect(scene.getByRole("link", { name: /Dashboards/ })).toHaveAttribute(
    "href",
    /\/dashboards$/,
  );

  // A pile opens its table.
  await scene.getByRole("link", { name: "Books", exact: true }).click();
  await expect(page.getByTestId("breadcrumbs").getByText("Books")).toBeVisible();

  // On a narrow screen the scene gives way to the tiles, as legacy's did.
  await page.setViewportSize({ width: 600, height: 900 });
  await page.goBack();
  await expect(page.getByRole("link", { name: /Authors/ })).toBeVisible();
  await expect(page.getByTestId("sun-scene")).toBeHidden();

  await context.close();
});

test("each pile counts its records, and offers a new one to whoever may add one", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tables } = await library();
  for (const _ of [1, 2]) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tables.Books, data: {} },
    });
    expect(created.status(), await created.text()).toBe(201);
  }
  const viewport = { width: 1440, height: 1000 };

  const context = await browser.newContext({ storageState: await api.storageState(), viewport });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}`);
  const scene = page.getByTestId("sun-scene");
  const books = scene.getByTestId("sun-pile").filter({ hasText: "Books" });
  await expect(books.getByTestId("sun-pile-count")).toHaveText("2 records");
  await expect(
    scene.getByTestId("sun-pile").filter({ hasText: "Authors" }).getByTestId("sun-pile-count"),
  ).toHaveText("0 records");

  // The link names the form in its address, so it opens in a new tab as well…
  const add = scene.getByRole("link", { name: "New record in Books" });
  await expect(add).toHaveAttribute("href", /\/t\/books\?new=1$/);
  // …and a plain click opens the table with the form already open.
  await add.click();
  await expect(page.getByTestId("breadcrumbs").getByText("Books")).toBeVisible();
  const cancel = page.getByRole("button", { name: "Cancel", exact: true });
  await expect(cancel).toBeVisible();
  // Closed, the address stops asking for it, so a reload does not reopen it.
  await cancel.click();
  await expect(page).not.toHaveURL(/new=1/);
  await page.reload();
  await expect(page.getByRole("button", { name: "Cancel", exact: true })).toHaveCount(0);
  await context.close();

  // A viewer sees the count and no button: one that would only be refused.
  const viewer = await addMember(api, workspaceId, "viewer");
  const theirs = await browser.newContext({
    storageState: await viewer.api.storageState(),
    viewport,
  });
  const view = await theirs.newPage();
  await view.goto(`/w/${workspaceId}/a/${appId}`);
  const theirScene = view.getByTestId("sun-scene");
  await expect(
    theirScene.getByTestId("sun-pile").filter({ hasText: "Books" }).getByTestId("sun-pile-count"),
  ).toHaveText("2 records");
  await expect(theirScene.getByRole("link", { name: /^New record in/ })).toHaveCount(0);
  await theirs.close();
});
