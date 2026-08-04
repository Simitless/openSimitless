import { type Browser, expect, test } from "@playwright/test";
import { createField, freshApp } from "./helpers";

/**
 * Embeddable widgets: perspective shares and public create-links are the two
 * pages the app will let a maker frame elsewhere. `EmbedSnippet` (shared by
 * both `EntriesArea.tsx`'s share block and `SchemaPanel.tsx`'s
 * `CreateLinkControl`) generates the `<iframe src="...?embed=1">` markup;
 * `?embed=1` is what tells the target page to shed its full-page chrome.
 * The Caddy `frame-ancestors` policy that actually allows the framing lives
 * outside this dev environment (no Caddy in front of the Vite dev server) —
 * that part is a deployment concern, covered in docs/OPERATIONS.md §Embedding
 * instead of here.
 */

async function openSchema(browser: Browser, api: Parameters<typeof createField>[0], url: string) {
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(url);
  await page.getByRole("button", { name: /got it/i }).click();
  await page.getByRole("button", { name: /^🗂/ }).first().click();
  await page.getByRole("button", { name: /schema/i }).click();
  return { context, page };
}

test("create-link embed snippet carries ?embed=1, and the embedded form still submits", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  await createField(api, workspaceId, appId, tableId, "text", "Name", { required: true });

  const { context, page } = await openSchema(browser, api, `/w/${workspaceId}/a/${appId}`);

  // exact: the ❔ beside it is named "Help about the public create link",
  // which Playwright's default substring match would also pick up.
  await page.getByRole("button", { name: "Create link", exact: true }).click();
  await expect(page.getByText("embed")).toBeVisible();
  await page.getByRole("button", { name: "embed" }).click();

  const snippet = page.getByTestId("embed-snippet");
  const markup = (await snippet.textContent()) ?? "";
  expect(markup).toContain("<iframe");
  expect(markup).toContain("?embed=1");
  expect(markup).toContain("submission form");

  // Pull the real URL straight out of the snippet (rather than re-deriving
  // it) so this test fails if EmbedSnippet's own URL construction ever
  // drifts from what CreateLinkControl passed it.
  const src = /src="([^"]+)"/.exec(markup)?.[1];
  expect(src, markup).toBeTruthy();

  const embedded = await context.newPage();
  await embedded.goto(src!);
  await embedded.getByLabel("Name").fill("From the iframe");
  await embedded.getByRole("button", { name: "Save" }).click();
  await expect(embedded.getByText("Thank you")).toBeVisible();

  await context.close();
});

test("a perspective's public link renders full chrome normally and sheds it under ?embed=1", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  await createField(api, workspaceId, appId, tableId, "text", "Title");

  const perspective = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives`,
    { data: { name: "Shared", typeId: tableId, viewKind: "table", config: {} } },
  );
  expect(perspective.ok(), await perspective.text()).toBeTruthy();
  const { id: perspectiveId } = (await perspective.json()) as { id: string };
  const shared = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives/${perspectiveId}/share`,
  );
  const { token } = (await shared.json()) as { token: string };

  const context = await browser.newContext();
  const page = await context.newPage();

  await page.goto(`/p/${token}`);
  await expect(page.getByRole("heading", { name: "Shared" })).toBeVisible();
  await expect(page.getByText("Powered by Simitless")).toBeVisible();

  await page.goto(`/p/${token}?embed=1`);
  await expect(page.getByRole("heading", { name: "Shared" })).toBeVisible();
  await expect(page.getByText("Powered by Simitless")).toHaveCount(0);

  await context.close();
});
