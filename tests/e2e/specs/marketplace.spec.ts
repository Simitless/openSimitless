import { expect, request as pwRequest, test } from "./fixtures";
import { API_BASE, createField, createWorkspace, freshApp } from "./helpers";

/**
 * B29 — Marketplace. Free (no payments), reusing the M21 template
 * import/export pipeline for the install step. Covers the full loop:
 * publish → public browse/detail (genuinely unauthenticated) → install into
 * a different workspace (a real remapped copy, not a link to the source
 * app) → install count → unpublish.
 */
test("publish, browse anonymously, install into another workspace, unpublish", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Name");

  const published = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/marketplace/publish`,
    { data: { title: "CRM Starter", description: "A tiny CRM.", category: "sales" } },
  );
  expect(published.ok(), await published.text()).toBeTruthy();
  expect((await published.json()).published).toBe(true);

  // Republishing the same app updates the existing listing (200, not 201).
  const republished = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/marketplace/publish`,
    { data: { title: "CRM Starter v2", description: "Updated.", category: "sales" } },
  );
  expect(republished.status()).toBe(200);

  // Browse — with a genuinely unauthenticated context, no cookies at all.
  const anon = await pwRequest.newContext({ baseURL: API_BASE });
  const listResponse = await anon.get("/api/marketplace/listings?category=sales");
  expect(listResponse.ok(), await listResponse.text()).toBeTruthy();
  const { listings, total } = (await listResponse.json()) as {
    listings: { id: string; title: string; installCount: number }[];
    total: number;
  };
  expect(total).toBeGreaterThanOrEqual(1);
  const listing = listings.find((entry) => entry.title === "CRM Starter v2");
  expect(listing, "republished listing should appear under its new title").toBeTruthy();
  expect(listing!.installCount).toBe(0);

  const detailResponse = await anon.get(`/api/marketplace/listings/${listing!.id}`);
  expect(detailResponse.ok(), await detailResponse.text()).toBeTruthy();
  const detail = (await detailResponse.json()) as {
    preview: { tables: { name: string; fields: { name: string }[] }[] };
  };
  const previewTable = detail.preview.tables.find((candidate) =>
    candidate.fields.some((field) => field.name === "Name"),
  );
  expect(previewTable, "the published table/field should show in the preview").toBeTruthy();

  // Install into a second, independent workspace — same user, different
  // workspace, proving install is a real remapped copy, not a link back.
  const targetWs = await createWorkspace(api);
  const installResponse = await api.post(
    `/api/workspaces/${targetWs.id}/marketplace/listings/${listing!.id}/install`,
    { data: {} },
  );
  expect(installResponse.ok(), await installResponse.text()).toBeTruthy();
  const installedApp = (await installResponse.json()) as { id: string; name: string };
  expect(installedApp.id).not.toBe(appId);

  const installedTypes = (await (
    await api.get(`/api/workspaces/${targetWs.id}/applications/${installedApp.id}/types`)
  ).json()) as { id: string; name: string }[];
  const installedField = installedTypes.find((node) => node.name === "Name");
  expect(installedField, "the installed app should carry the same field structure").toBeTruthy();
  expect(installedField!.id).not.toBe(title.id); // remapped, not copied verbatim

  // Install count went up, visible to an anonymous browse again.
  const afterInstall = (await (
    await anon.get(`/api/marketplace/listings/${listing!.id}`)
  ).json()) as { installCount: number };
  expect(afterInstall.installCount).toBe(1);

  // Unpublish — the listing is gone from public view.
  const unpublished = await api.delete(
    `/api/workspaces/${workspaceId}/applications/${appId}/marketplace/listing`,
  );
  expect(unpublished.ok(), await unpublished.text()).toBeTruthy();
  const goneResponse = await anon.get(`/api/marketplace/listings/${listing!.id}`);
  expect(goneResponse.status()).toBe(404);

  await anon.dispose();
});

test("a workspace outsider cannot publish someone else's app", async () => {
  const owner = await freshApp();
  const outsider = await freshApp();

  const attempt = await outsider.api.post(
    `/api/workspaces/${owner.workspaceId}/applications/${owner.appId}/marketplace/publish`,
    { data: { title: "Not mine", description: "", category: "other" } },
  );
  expect(attempt.status(), await attempt.text()).toBe(403);
});

test("the marketplace shows the template catalogue, and its search covers it", async ({ page }) => {
  // Signed out: the marketplace is a public page, and a visitor arriving
  // before anything is published must still find ready-made apps there.
  await page.goto("/marketplace");
  const templates = page.getByRole("region", { name: "Templates by Simitless" });
  await expect(templates).toBeVisible();
  const cards = templates.getByRole("link");
  await expect(cards.first()).toHaveAttribute("href", /^\/templates\/[\w-]+$/);
  const total = await cards.count();
  expect(total).toBeGreaterThan(10);

  await page.getByPlaceholder("Search the marketplace…").fill("crm");
  await expect(cards).not.toHaveCount(total);
  await expect(cards.first()).toContainText(/crm/i);

  // A category is a listing's; templates have none, so choosing one hides them.
  await page.getByPlaceholder("Search the marketplace…").fill("");
  await page.getByRole("button", { name: "sales", exact: true }).click();
  await expect(templates).toBeHidden();
});
