import { expect, test, request as pwRequest } from "./fixtures";
import { API_BASE } from "./helpers";

/**
 * M32 — the public template surface: catalogue, per-template demo data, the
 * SEO pages that make each template findable, and the one-click path from a
 * marketing page to a real working app.
 */

async function publicApi() {
  return pwRequest.newContext({
    baseURL: API_BASE,
    // Browsers always send an Origin; Better Auth refuses cookie-bearing
    // POSTs without one.
    extraHTTPHeaders: { Origin: "http://localhost:5173" },
  });
}

test("the catalogue and a template's preview are public and well-shaped", async () => {
  const api = await publicApi();

  const listed = await api.get("/api/templates");
  expect(listed.ok(), await listed.text()).toBeTruthy();
  const templates = (await listed.json()) as {
    slug: string;
    name: string;
    tables: number;
    fields: number;
  }[];
  expect(templates.length).toBeGreaterThan(10);

  // Pick a template with a real structure to assert against.
  const target = templates.find((template) => template.tables >= 1 && template.fields >= 2)!;
  expect(target).toBeTruthy();

  const preview = await api.get(`/api/templates/${target.slug}/preview`);
  expect(preview.ok(), await preview.text()).toBeTruthy();
  const shaped = (await preview.json()) as {
    slug: string;
    name: string;
    tables: { name: string; fields: { name: string; kind: string }[]; subTables: unknown[] }[];
    counts: { tables: number; fields: number };
    views: string[];
  };
  expect(shaped.slug).toBe(target.slug);
  expect(shaped.name).toBe(target.name);
  expect(shaped.counts.tables).toBe(target.tables);
  expect(shaped.counts.fields).toBe(target.fields);
  expect(shaped.tables.length).toBeGreaterThan(0);
  // Every rendered column carries a real field name and kind.
  for (const field of shaped.tables.flatMap((table) => table.fields)) {
    expect(field.name.length).toBeGreaterThan(0);
    expect(field.kind.length).toBeGreaterThan(0);
  }

  // Unknown and unsafe slugs never reach the filesystem.
  expect((await api.get("/api/templates/no-such-template/preview")).status()).toBe(404);
  expect((await api.get("/api/templates/..%2F..%2Fetc%2Fpasswd/preview")).status()).toBe(404);
});

test("templates are indexable: sitemap entries and bot meta pages", async () => {
  const api = await publicApi();
  const templates = (await (await api.get("/api/templates")).json()) as {
    slug: string;
    name: string;
  }[];
  const sample = templates[0]!;

  const sitemap = await api.get("/sitemap.xml");
  expect(sitemap.ok()).toBeTruthy();
  const xml = await sitemap.text();
  expect(xml).toContain("/templates");
  expect(xml).toContain(`/templates/${sample.slug}`);

  // The per-template bot page carries its own title/description card.
  const meta = await api.get(`/templates/${sample.slug}`);
  expect(meta.ok(), await meta.text()).toBeTruthy();
  const html = await meta.text();
  expect(html).toContain('property="og:title"');
  expect(html).toContain(sample.name);
  expect(html).toContain('rel="canonical"');

  // The catalogue page too, including its localized variants.
  expect((await api.get("/templates")).ok()).toBeTruthy();
  expect((await api.get("/fr/templates")).ok()).toBeTruthy();
  expect((await api.get("/xx/templates")).status()).toBe(404);
  expect((await api.get("/templates/no-such-template")).status()).toBe(404);
});

test("the catalogue and demo pages render, and the CTA lands in a real app", async ({ page }) => {
  await page.goto("/templates");
  await expect(page.getByRole("heading", { name: /start from a ready-made app/i })).toBeVisible();

  // Search narrows the grid, then open the first template's demo.
  const cards = page.locator('a[href^="/templates/"]');
  await expect(cards.first()).toBeVisible();
  const before = await cards.count();
  await page.getByPlaceholder(/search templates/i).fill("zzzz-no-such-template");
  await expect(page.getByText(/no template matches/i)).toBeVisible();
  await page.getByPlaceholder(/search templates/i).fill("");
  await expect(cards).toHaveCount(before);

  await cards.first().click();
  await expect(page.getByRole("heading", { name: /what.s inside/i })).toBeVisible();
  // The preview renders the template's real structure: a table tab and columns.
  await expect(page.locator("table thead th").first()).toBeVisible();
  await expect(page.getByText(/columns are the template.s real fields/i)).toBeVisible();

  // One click: guest session → workspace → the app opens.
  await page
    .getByRole("button", { name: /try this template free/i })
    .first()
    .click();
  await page.waitForURL(/\/w\/[^/]+\/a\/[^/]+/, { timeout: 30_000 });
});

test("one click from a demo page: guest session → workspace → working app", async () => {
  const api = await publicApi();
  const templates = (await (await api.get("/api/templates")).json()) as {
    slug: string;
    tables: number;
    fields: number;
  }[];
  const target = templates.find((template) => template.tables >= 1 && template.fields >= 2)!;

  // What the "Try this template free" button does, step by step.
  const guest = await api.post("/api/auth/sign-in/anonymous", { data: {} });
  expect(guest.ok(), await guest.text()).toBeTruthy();

  const workspace = await api.post("/api/workspaces", {
    data: { name: "My workspace", slug: `my-workspace-${Date.now()}` },
  });
  expect(workspace.status(), await workspace.text()).toBe(201);
  const workspaceId = ((await workspace.json()) as { id: string }).id;

  const definition = await (await api.get(`/api/templates/${target.slug}`)).json();
  const imported = await api.post(`/api/workspaces/${workspaceId}/applications/import`, {
    data: definition,
  });
  expect(imported.status(), await imported.text()).toBe(201);
  const appId = ((await imported.json()) as { id: string }).id;

  // The app is real: the template's types landed, with fresh typed ids.
  const types = (await (
    await api.get(`/api/workspaces/${workspaceId}/applications/${appId}/types`)
  ).json()) as { id: string; kind: string }[];
  expect(types.length).toBe(target.tables + target.fields);
  for (const node of types) expect(node.id).toMatch(/^typ_/);
});

/**
 * B160 — the demo page promises "claim it later and keep everything". This is
 * the app keeping that promise: a guest is told how on every page, is asked
 * before signing out loses the workspace, and keeps it on claiming.
 */
test("a guest is shown how to keep their work, and keeps it", async ({ page }) => {
  await page.goto("/templates");
  await page.locator('a[href^="/templates/"]').first().click();
  await page
    .getByRole("button", { name: /try this template free/i })
    .first()
    .click();
  await page.waitForURL(/\/w\/[^/]+\/a\/[^/]+/, { timeout: 30_000 });
  const workspacePath = new URL(page.url()).pathname.split("/a/")[0]!;

  const banner = page.getByTestId("guest-banner");
  await expect(banner).toBeVisible();

  // Signing out asks first; saying no leaves the guest where they were.
  let asked = "";
  page.once("dialog", (dialog) => {
    asked = dialog.message();
    void dialog.dismiss();
  });
  await page
    .getByRole("button", { name: /^sign out$/i })
    .filter({ visible: true })
    .first()
    .click();
  expect(asked).toMatch(/won.t be able to come back/i);
  await expect(banner).toBeVisible();

  // The banner's link opens the claim form, ready to type into.
  await banner.getByRole("link", { name: /keep my work/i }).click();
  await page.waitForURL(/\/account#claim$/);
  const email = page.locator("#claim").getByPlaceholder(/email/i);
  await expect(email).toBeFocused();

  // Claiming makes the session a real account's: the banner goes, and the
  // workspace made as a guest is still there.
  await email.fill(`b160-${Date.now()}@example.com`);
  await page
    .locator("#claim")
    .getByPlaceholder(/password/i)
    .fill("a-strong-password-1");
  await page
    .locator("#claim")
    .getByRole("button", { name: /create my account/i })
    .click();
  await expect(page.locator("#claim")).toHaveCount(0, { timeout: 15_000 });
  await expect(banner).toHaveCount(0);
  await page.goto(workspacePath);
  await expect(page.getByText(/my workspace/i).first()).toBeVisible();
});
