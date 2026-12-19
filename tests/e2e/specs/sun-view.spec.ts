import { expect, test } from "./fixtures";
import { createApp, createTable, createWorkspace, signUp } from "./helpers";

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
  for (const name of ["Books", "Authors", "Loans", "Members"])
    await createTable(api, workspace.id, application.id, name);
  const set = await api.patch(`/api/workspaces/${workspace.id}/applications/${application.id}`, {
    data: { mainView: { kind: "sun", config: {} } },
  });
  expect(set.ok(), await set.text()).toBeTruthy();
  return { api, workspaceId: workspace.id, appId: application.id };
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
  await expect(scene.getByRole("link", { name: /Members/ })).toBeVisible();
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
  await scene.getByRole("link", { name: /Books/ }).click();
  await expect(page.getByTestId("breadcrumbs").getByText("Books")).toBeVisible();

  // On a narrow screen the scene gives way to the tiles, as legacy's did.
  await page.setViewportSize({ width: 600, height: 900 });
  await page.goBack();
  await expect(page.getByRole("link", { name: /Authors/ })).toBeVisible();
  await expect(page.getByTestId("sun-scene")).toBeHidden();

  await context.close();
});
