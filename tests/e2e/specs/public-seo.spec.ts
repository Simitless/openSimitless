import { expect, request as pwRequest, test } from "./fixtures";
import { API_BASE, createApp, createWorkspace, signUp } from "./helpers";

/**
 * B25 — robots.txt / sitemap.xml / bot meta pages / auto T&C. These live on
 * the API server (Caddy routes the paths there in production), so they are
 * asserted against :3001 directly.
 */

const anon = () => pwRequest.newContext({ baseURL: API_BASE });

test("robots.txt allows crawling and points at the sitemap", async () => {
  const res = await (await anon()).get("/robots.txt");
  expect(res.ok()).toBeTruthy();
  const body = await res.text();
  expect(body).toContain("Disallow: /api/");
  expect(body).toContain("Sitemap: ");
});

test("an open app appears in sitemap.xml with hreflang alternates", async () => {
  const { api } = await signUp();
  const workspace = await createWorkspace(api);
  const app = await createApp(api, workspace.id);
  await api.patch(`/api/workspaces/${workspace.id}/applications/${app.id}`, {
    data: { open: true },
  });

  const res = await (await anon()).get("/sitemap.xml");
  expect(res.ok()).toBeTruthy();
  const xml = await res.text();
  // By name (B92): the address a search engine is given is one a person can
  // read. The ids still work; they are not what is advertised.
  expect(xml).toContain(`/en/open/${workspace.slug}/${app.slug}</loc>`);
  expect(xml).not.toContain(`/open/${workspace.id}/`);
  expect(xml).toContain(`hreflang="x-default"`);
});

test("bot meta page: canonical is locale-explicit, locale segment honoured", async () => {
  const { api } = await signUp();
  const workspace = await createWorkspace(api);
  const app = await createApp(api, workspace.id, "Inventaire Público");
  await api.patch(`/api/workspaces/${workspace.id}/applications/${app.id}`, {
    data: { open: true, config: { description: "A very public inventory" } },
  });

  const plain = await (await anon()).get(`/open/${workspace.id}/${app.id}`);
  expect(plain.ok()).toBeTruthy();
  const html = await plain.text();
  expect(html).toContain(`<meta property="og:title" content="Inventaire Público — Simitless">`);
  expect(html).toContain(`content="A very public inventory"`);
  expect(html).toContain(`rel="canonical" href=`);
  // Asked for by ids, and the canonical address is still the one in names.
  expect(html).toContain(`/en/open/${workspace.slug}/${app.slug}">`);
  expect(html).toContain(`hreflang="fr"`);

  const french = await (await anon()).get(`/fr/open/${workspace.id}/${app.id}`);
  expect(french.ok()).toBeTruthy();
  expect(await french.text()).toContain(
    `rel="canonical" href="http://localhost:5173/fr/open/${workspace.slug}/${app.slug}"`,
  );
  // Asked for by name, the same page.
  const named = await (await anon()).get(`/open/${workspace.slug}/${app.slug}`);
  expect(named.ok()).toBeTruthy();
  expect(await named.text()).toContain(
    `<meta property="og:title" content="Inventaire Público — Simitless">`,
  );

  // Unknown locale segment and closed apps both 404.
  expect((await (await anon()).get(`/xx/open/${workspace.id}/${app.id}`)).status()).toBe(404);
  const closed = await createApp(api, workspace.id, "Private App");
  expect((await (await anon()).get(`/open/${workspace.id}/${closed.id}`)).status()).toBe(404);
});

test("auto T&C endpoint composes operator, access and licence facts", async () => {
  const { api } = await signUp();
  const workspace = await createWorkspace(api);
  const app = await createApp(api, workspace.id, "Terms App");
  await api.patch(`/api/workspaces/${workspace.id}/applications/${app.id}`, {
    data: {
      open: true,
      openSubmit: true,
      config: { description: "Terms demo", licence: "cc-by", termsUrl: "https://example.com/t" },
    },
  });

  const res = await (await anon()).get(`/api/open/${workspace.id}/${app.id}/legal`);
  expect(res.ok()).toBeTruthy();
  const legal = (await res.json()) as Record<string, unknown>;
  expect(legal.appName).toBe("Terms App");
  expect(legal.workspaceName).toBe(workspace.name);
  expect(legal.operatorName).toBeTruthy();
  expect(legal.licence).toBe("cc-by");
  expect(legal.termsUrl).toBe("https://example.com/t");
  expect(legal.openSubmit).toBe(true);

  // Not available for non-open apps.
  const closed = await createApp(api, workspace.id, "Closed");
  expect((await (await anon()).get(`/api/open/${workspace.id}/${closed.id}/legal`)).status()).toBe(
    404,
  );
});
