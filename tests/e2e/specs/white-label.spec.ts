import { expect, test } from "@playwright/test";
import { createTable, freshApp, type signUp } from "./helpers";

/**
 * B32 — the last two legacy chrome flags: `greyhead` and `wl`.
 *
 * `nobread` and `nofoot` already came across as `hideBreadcrumbs` /
 * `hideFooter`. `greyhead` is the app header without its brand tint, and `wl`
 * drops the platform attribution from an app's public pages — the app-level
 * counterpart of the `noFootCopyright` record flag B15 already shipped.
 *
 * Reselling apps under your own brand is a different thing and lives in the
 * commercial layer; this is attribution only.
 */

/** Share a perspective publicly and return its token. */
async function publish(
  api: Awaited<ReturnType<typeof signUp>>["api"],
  workspaceId: string,
  appId: string,
  typeId: string,
) {
  const created = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives`,
    { data: { typeId, name: "Public list", viewKind: "table", config: {} } },
  );
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id } = (await created.json()) as { id: string };

  const shared = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives/${id}/share`,
    { data: {} },
  );
  expect(shared.ok(), await shared.text()).toBeTruthy();
  return (await shared.json()) as { token: string };
}

test("a public page carries the attribution until the app asks it not to", async ({ browser }) => {
  const { api, workspaceId, appId } = await freshApp();
  const table = await createTable(api, workspaceId, appId, "Widgets");
  const { token } = await publish(api, workspaceId, appId, table.id);

  const context = await browser.newContext();
  const page = await context.newPage();

  // Default: the attribution is there. Asserting this first means the test
  // below cannot pass merely because the string was never rendered at all.
  await page.goto(`/p/${token}`);
  await expect(page.getByText("Powered by Simitless")).toBeVisible();

  const set = await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { config: { whiteLabel: true } },
  });
  expect(set.ok(), await set.text()).toBeTruthy();

  await page.goto(`/p/${token}`);
  // The page still renders — this hides a line, it does not break the share.
  await expect(page.getByText("Widgets")).toBeVisible();
  await expect(page.getByText("Powered by Simitless")).toHaveCount(0);

  await context.close();
});

test("the flag reaches the public bundle, and nothing else of the app's config does", async () => {
  const { api, workspaceId, appId } = await freshApp();
  const table = await createTable(api, workspaceId, appId, "Widgets");
  const { token } = await publish(api, workspaceId, appId, table.id);

  await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    // A second, private-ish setting alongside it: only `whiteLabel` should
    // cross to a bundle that anybody holding the link can read.
    data: { config: { whiteLabel: true, welcomeMessage: "internal note" } },
  });

  const bundle = await (await api.get(`/api/public/p/${token}`)).json();
  const body = JSON.stringify(bundle);
  expect((bundle as { whiteLabel: boolean }).whiteLabel).toBe(true);
  expect(body, "the app's other config leaked into the public bundle").not.toContain(
    "internal note",
  );
});

test("the plain-header flag drops the brand rule without dropping the colour", async ({
  browser,
}) => {
  const { api, workspaceId, appId } = await freshApp();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();

  await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { config: { brandColor: "#ff0000" } },
  });
  await page.goto(`/w/${workspaceId}/a/${appId}`);
  const brandRule = page.locator("div.mb-3.h-1.rounded");
  await expect(brandRule).toHaveCount(1);

  const updated = await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { config: { greyHeader: true } },
  });
  expect(updated.ok(), await updated.text()).toBeTruthy();
  await page.reload();
  await expect(brandRule).toHaveCount(0);

  // The colour itself survives: a plain header is not a request to forget it,
  // and config patches merge rather than replace.
  const app = (await updated.json()) as { config: { brandColor?: string; greyHeader?: boolean } };
  expect(app.config.brandColor).toBe("#ff0000");
  expect(app.config.greyHeader).toBe(true);

  await context.close();
});
