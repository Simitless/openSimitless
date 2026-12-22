import { expect, request as pwRequest, test } from "./fixtures";
import { API_BASE, API_BASE_S3, createApp, freshApp } from "./helpers";

/**
 * B156 — a domain of its own for what customers publish.
 *
 * Asked of the :3002 instance, the only one with `PUBLIC_APPS_DOMAIN` set
 * (`apps.example.test`): switched on for the whole suite it would move every
 * public page a spec opens off the host its session is on. Hosts under it
 * are named in `Host`, the one thing the server reads them from, so these
 * are the answers a browser on `acme.apps.example.test` would get. The web
 * app's own half (moving a visitor, the links a maker is shown) is unit
 * tested in `addresses.test.ts`.
 */

const BOT = { "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" };

async function openApp() {
  const fixture = await freshApp();
  const { api, workspaceId, appId } = fixture;
  const opened = await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { open: true },
  });
  expect(opened.ok(), await opened.text()).toBeTruthy();
  const workspace = (await (await api.get(`/api/workspaces/${workspaceId}`)).json()) as {
    slug: string;
  };
  const apps = (await (await api.get(`/api/workspaces/${workspaceId}/applications`)).json()) as {
    id: string;
    slug: string;
  }[];
  const app = apps.find((row) => row.id === appId)!;
  return { ...fixture, workspaceSlug: workspace.slug, appSlug: app.slug };
}

/** A client of the :3002 instance that keeps redirects to itself. */
const appsInstance = () => pwRequest.newContext({ baseURL: API_BASE_S3, maxRedirects: 0 });

test("a workspace's host on the apps domain is a name for that workspace", async () => {
  const { workspaceId, workspaceSlug } = await openApp();
  const instance = await appsInstance();

  // What the proxy's certificate `ask` and the web app's host lookup read.
  const asked = await instance.get(`/api/public/domain?domain=${workspaceSlug}.apps.example.test`);
  expect(asked.status(), await asked.text()).toBe(200);
  expect(await asked.json()).toMatchObject({ matched: true, workspaceId, appId: null });

  // A workspace that does not exist, the apps domain itself and a name kept
  // for the operator are nobody's: no certificate for any of them.
  for (const domain of [
    "no-such-workspace-b156.apps.example.test",
    "apps.example.test",
    "www.apps.example.test",
  ]) {
    const refused = await instance.get(`/api/public/domain?domain=${domain}`);
    expect(refused.status(), domain).toBe(404);
  }

  // The instance without the setting knows nothing of it.
  const plain = await pwRequest.newContext({ baseURL: API_BASE });
  expect(
    (await plain.get(`/api/public/domain?domain=${workspaceSlug}.apps.example.test`)).status(),
  ).toBe(404);
});

test("the platform's host moves a public page to the apps domain, and only a public one", async () => {
  const { api, workspaceId, appId, workspaceSlug, appSlug } = await openApp();
  const instance = await appsInstance();

  // A crawler on the long address gets a permanent redirect to the short one
  // on the workspace's host, with whatever followed the app.
  const moved = await instance.get(`/open/${workspaceSlug}/${appSlug}/t/anything?x=1`, {
    headers: BOT,
  });
  expect(moved.status(), await moved.text()).toBe(301);
  expect(moved.headers().location).toBe(
    `http://${workspaceSlug}.apps.example.test:5173/open/${appSlug}/t/anything?x=1`,
  );

  // The ids an old link was written with move to the same place.
  const byIds = await instance.get(`/open/${workspaceId}/${appId}`, { headers: BOT });
  expect(byIds.status()).toBe(301);
  expect(byIds.headers().location).toBe(
    `http://${workspaceSlug}.apps.example.test:5173/open/${appSlug}`,
  );

  // A private app is the same "not found" it always was: where it would have
  // gone is nothing a stranger may learn.
  const hidden = await createApp(api, workspaceId);
  const notMoved = await instance.get(`/open/${workspaceSlug}/${hidden.id}`, { headers: BOT });
  expect(notMoved.status()).toBe(404);

  // The browser's lookup says where the page lives now.
  const looked = await instance.get(`/api/public-address/${workspaceSlug}/${appSlug}`);
  expect(await looked.json()).toMatchObject({
    appsOrigin: `http://${workspaceSlug}.apps.example.test:5173`,
  });
});

test("on the workspace's host the page is at home: no redirect, its own sitemap", async () => {
  const { workspaceSlug, appSlug } = await openApp();
  const instance = await appsInstance();
  const host = `${workspaceSlug}.apps.example.test:5173`;

  const card = await instance.get(`/open/${appSlug}`, { headers: { ...BOT, Host: host } });
  expect(card.status(), await card.text()).toBe(200);
  expect(await card.text()).toContain(`http://${host}/open/${appSlug}`);

  const sitemap = await (await instance.get("/sitemap.xml", { headers: { Host: host } })).text();
  expect(sitemap).toContain(`http://${host}/open/${appSlug}`);

  // The platform's sitemap no longer lists it: it is not that host's page.
  const platform = await (await instance.get("/sitemap.xml")).text();
  expect(platform).not.toContain(`/open/${workspaceSlug}/`);

  // The page's own lookup, asked on its host, sends nobody anywhere.
  const looked = await instance.get(`/api/public-address/${workspaceSlug}/${appSlug}`, {
    headers: { Host: host },
  });
  expect(await looked.json()).not.toHaveProperty("appsOrigin");
});

test("a workspace's host on the apps domain may carry a session; a lookalike may not", async () => {
  const { workspaceSlug } = await openApp();
  const instance = await appsInstance();
  const allowedOrigin = async (origin: string) =>
    (
      await instance.fetch("/api/health", {
        method: "OPTIONS",
        // B158 — on the page's own host, where its requests go.
        headers: {
          Origin: origin,
          Host: new URL(origin).host,
          "Access-Control-Request-Method": "GET",
        },
      })
    ).headers()["access-control-allow-origin"] ?? null;

  const own = `http://${workspaceSlug}.apps.example.test:5173`;
  expect(await allowedOrigin(own)).toBe(own);
  expect(
    await allowedOrigin(`http://${workspaceSlug}.apps.example.test.evil.test:5173`),
  ).toBeNull();
  expect(await allowedOrigin("http://www.apps.example.test:5173")).toBeNull();
});

test("names kept for the operator are not given to a workspace", async () => {
  const { api } = await freshApp();
  const created = await api.post("/api/workspaces", { data: { name: "Mail", slug: "mail" } });
  expect(created.ok(), await created.text()).toBeTruthy();
  const workspace = (await created.json()) as { id: string; slug: string };
  expect(workspace.slug).not.toBe("mail");
  expect(workspace.slug).toMatch(/^mail-\d+$/);

  const renamed = await api.patch(`/api/workspaces/${workspace.id}`, { data: { slug: "www" } });
  expect(renamed.status()).toBe(409);
  expect(await renamed.text()).toContain("reserved");
});

/**
 * B158 — a workspace's page is a trusted origin on its own host and nowhere
 * else. Asked as a browser would ask: a CORS preflight, and Better Auth's own
 * origin check, each naming the page in `Origin` and the host it is sent to
 * in `Host`. Before B158 every host on the apps domain was trusted
 * everywhere, so a page on one workspace's host could call another's with
 * the visitor's cookies.
 */
test("a workspace's page is trusted on its own host, and only there", async () => {
  const instance = await appsInstance();
  const acme = "acme-b158.apps.example.test:5173";
  const other = "other-b158.apps.example.test:5173";
  const page = `http://${acme}`;

  const preflight = (host: string) =>
    instance.fetch("/api/health", {
      method: "OPTIONS",
      headers: { Host: host, Origin: page, "Access-Control-Request-Method": "POST" },
    });
  const own = await preflight(acme);
  expect(own.headers()["access-control-allow-origin"]).toBe(page);
  expect(own.headers()["access-control-allow-credentials"]).toBe("true");
  for (const host of [other, "localhost:5173"]) {
    const elsewhere = await preflight(host);
    expect(elsewhere.headers()["access-control-allow-origin"], host).toBeUndefined();
  }

  // Better Auth refuses a cookie-bearing POST from an origin it does not
  // trust (403, "Invalid origin") before it reads the body; one it trusts
  // reaches the handler and is answered for its content instead.
  const signOut = (host: string) =>
    instance.post("/api/auth/sign-out", {
      headers: { Host: host, Origin: page, Cookie: "better-auth.session_token=b158" },
    });
  expect((await signOut(acme)).status()).not.toBe(403);
  for (const host of [other, "localhost:5173"]) {
    const refused = await signOut(host);
    expect(refused.status(), host).toBe(403);
  }
});
