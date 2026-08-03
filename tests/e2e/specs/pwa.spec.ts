import { expect, test } from "@playwright/test";
import { freshApp } from "./helpers";

/**
 * PWA/offline shell (ROADMAP.md backlog #10). The service worker itself only
 * registers in a production build (see registerServiceWorker.ts — Vite's dev
 * server, which this suite runs against, would fight a caching SW for no
 * offline benefit dev needs), so it isn't exercised here; `pnpm --filter
 * @simitless/web build` was used to confirm sw.js/manifest.webmanifest/icons
 * land at the dist root (see the PR description). What IS exercised: the
 * installability metadata every browser reads regardless of build mode, and
 * the offline banner, which is driven by navigator.onLine, not the SW.
 */

test("serves a valid web manifest, linked from the page", async ({ browser }) => {
  const { api, workspaceId } = await freshApp();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const authedPage = await context.newPage();
  await authedPage.goto(`/w/${workspaceId}`);

  const manifestHref = await authedPage
    .locator('link[rel="manifest"]')
    .getAttribute("href");
  expect(manifestHref).toBe("/manifest.webmanifest");

  const response = await authedPage.request.get(manifestHref!);
  expect(response.ok()).toBeTruthy();
  const manifest = (await response.json()) as {
    name: string;
    display: string;
    icons: { src: string; sizes: string }[];
  };
  expect(manifest.name).toBe("Simitless");
  expect(manifest.display).toBe("standalone");
  expect(manifest.icons.length).toBeGreaterThanOrEqual(2);
  for (const icon of manifest.icons) {
    const iconResponse = await authedPage.request.get(icon.src);
    expect(iconResponse.ok(), icon.src).toBeTruthy();
  }

  await context.close();
});

test("shows an offline banner when the network drops, and clears it when it returns", async ({
  browser,
}) => {
  const { api, workspaceId } = await freshApp();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const authedPage = await context.newPage();
  await authedPage.goto(`/w/${workspaceId}`);

  const banner = authedPage.getByText("You're offline.", { exact: false });
  await expect(banner).not.toBeVisible();

  await context.setOffline(true);
  await expect(banner).toBeVisible();

  await context.setOffline(false);
  await expect(banner).not.toBeVisible();

  await context.close();
});
