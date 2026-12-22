import type { APIRequestContext, APIResponse, Page } from "@playwright/test";
import postgres from "postgres";
import { expect, request as pwRequest, test } from "./fixtures";
import {
  API_BASE,
  createApp,
  createField,
  createTable,
  createWorkspace,
  entryPath,
  freshApp,
  oneEntryPath,
  openSettingsSection,
  proveStepUp,
  signUp,
} from "./helpers";

/**
 * B109 — a custom domain opens what it was pointed at: a workspace, or one
 * app.
 *
 * M49 could claim a domain, prove it and resolve it, for one app only, and
 * nothing in the web app asked the resolver anything: `/` on a customer's
 * host was the list of your workspaces. These tests are the two halves that
 * were missing — a domain for a whole workspace, and a front door that goes
 * where the domain points.
 *
 * ## Standing in for DNS
 *
 * Proving a domain needs a DNS record or a file served from it, which a test
 * run has neither of. `verifiedInDb` writes the fact the proof establishes,
 * as `markEmailVerified` does for an address: not a way round the check, the
 * thing the check would have recorded. The check itself has unit tests
 * (`domains.test.ts`).
 *
 * ## A second host with no DNS at all
 *
 * The browser half needs the web app on a host that is not the platform's.
 * `127.0.0.1` is one: the dev server answers on it, the browser treats it as
 * a different origin from `localhost` with its own cookies, and the server
 * accepts it as a host name. So it is claimed as a "domain". It can only be
 * claimed by one workspace at a time, which is why this file runs serially
 * and clears the claim before each test.
 */

const CONTROL_DB =
  process.env.CONTROL_DATABASE_URL ??
  "postgres://simitless:simitless@localhost:5433/simitless_control";
const OTHER_HOST = "127.0.0.1";
const OTHER_ORIGIN = `http://${OTHER_HOST}:5173`;

test.describe.configure({ mode: "serial" });

async function control<T>(run: (sql: ReturnType<typeof postgres>) => Promise<T>): Promise<T> {
  const sql = postgres(CONTROL_DB, { onnotice: () => {} });
  try {
    return await run(sql);
  } finally {
    await sql.end();
  }
}

const verifiedInDb = (domainId: string) =>
  control((sql) => sql`UPDATE custom_domains SET verified_at = now() WHERE id = ${domainId}`);

/** How many browsers an account has signed in from (B58), for one the test cannot ask as. */
const devicesInDb = async (email: string) =>
  control(
    async (sql) =>
      (
        await sql`SELECT count(*)::int AS n FROM known_devices d JOIN users u ON u.id = d.user_id WHERE u.email = ${email}`
      )[0].n as number,
  );

const forget = (domain: string) =>
  control((sql) => sql`DELETE FROM custom_domains WHERE domain = ${domain}`);

const named = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.example.test`;

type Api = Awaited<ReturnType<typeof signUp>>["api"];

async function claim(api: Api, workspaceId: string, domain: string, appId?: string | null) {
  const response = await api.post(`/api/workspaces/${workspaceId}/domains`, {
    data: { domain, ...(appId === undefined ? {} : { appId }) },
  });
  return response;
}

const resolve = async (api: Api, query: string) => {
  const response = await api.get(`/api/public/domain?${query}`);
  return { status: response.status(), body: (await response.json()) as Record<string, unknown> };
};

test.beforeEach(async () => {
  await forget(OTHER_HOST);
});
test.afterAll(async () => {
  await forget(OTHER_HOST);
});

test("a domain can be a whole workspace's, or one app's, and says which", async () => {
  const { api, workspaceId, appId } = await freshApp();
  const forWorkspace = named("team");
  const forApp = named("crm");

  // No app named: the workspace itself.
  const whole = await claim(api, workspaceId, forWorkspace);
  expect(whole.status(), await whole.text()).toBe(201);
  const wholeRow = (await whole.json()) as { id: string; appId: string | null };
  expect(wholeRow.appId).toBeNull();

  const one = await claim(api, workspaceId, forApp, appId);
  expect(one.status(), await one.text()).toBe(201);
  const oneRow = (await one.json()) as { id: string; appId: string | null };
  expect(oneRow.appId).toBe(appId);

  // An app of somebody else's workspace is not one a domain here can open.
  const other = await freshApp();
  const stolen = await claim(api, workspaceId, named("theirs"), other.appId);
  expect(stolen.status()).toBe(404);
  // And somebody else cannot manage this workspace's domains at all.
  expect((await other.api.get(`/api/workspaces/${workspaceId}/domains`)).status()).not.toBe(200);

  // Both are in the workspace's list; only the app's is in the app's.
  const listed = (await (await api.get(`/api/workspaces/${workspaceId}/domains`)).json()) as {
    domain: string;
  }[];
  expect(listed.map((row) => row.domain).sort()).toEqual([forApp, forWorkspace].sort());
  const ofApp = (await (
    await api.get(`/api/workspaces/${workspaceId}/applications/${appId}/domains`)
  ).json()) as { domain: string }[];
  expect(ofApp.map((row) => row.domain)).toEqual([forApp]);

  // Claimed is not proved: nothing resolves, and no certificate is offered.
  expect((await resolve(api, `host=${forWorkspace}`)).status).toBe(404);

  await verifiedInDb(wholeRow.id);
  await verifiedInDb(oneRow.id);

  expect((await resolve(api, `host=${forWorkspace}`)).body).toEqual({
    matched: true,
    workspaceId,
    appId: null,
    publicPage: null,
  });
  // A private app: its makers are sent in, nobody else is sent anywhere.
  expect((await resolve(api, `host=${forApp}`)).body).toEqual({
    matched: true,
    workspaceId,
    appId,
    publicPage: null,
  });

  // Opened to visitors, the domain says where they land.
  const opened = await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { open: true },
  });
  expect(opened.ok(), await opened.text()).toBeTruthy();
  expect((await resolve(api, `host=${forApp}`)).body.publicPage).toBe("open");
  // The proxy's question (`?domain=`) is only ever yes or no.
  const asked = await resolve(api, `domain=${forApp}`);
  expect(asked.status).toBe(200);
  expect(asked.body.publicPage).toBeNull();

  // Removed through the workspace's door, it stops resolving.
  expect((await api.delete(`/api/workspaces/${workspaceId}/domains/${oneRow.id}`)).status()).toBe(
    204,
  );
  expect((await resolve(api, `host=${forApp}`)).status).toBe(404);
});

test("the front door of a custom domain opens the workspace or the app it points at", async ({
  browser,
}) => {
  const { api, workspaceId, appId } = await freshApp();
  const second = await createApp(api, workspaceId);

  // The same account, on the other host. Cookies are per host, as they are
  // on a real custom domain; this stands in for signing in there.
  const state = await api.storageState();
  const onOtherHost = {
    ...state,
    cookies: state.cookies.map((cookie) => ({ ...cookie, domain: OTHER_HOST })),
  };

  // 1. The domain is the workspace's.
  const whole = await claim(api, workspaceId, OTHER_HOST);
  expect(whole.status(), await whole.text()).toBe(201);
  await verifiedInDb(((await whole.json()) as { id: string }).id);

  const member = await browser.newContext({ storageState: onOtherHost });
  const page = await member.newPage();
  await page.goto(`${OTHER_ORIGIN}/`);
  // Both apps: it is the workspace, not one of them.
  await expect(page.getByRole("link", { name: second.name }).first()).toBeVisible();
  // …at the host's own address: the domain already says which workspace (B121).
  await expect(page).toHaveURL(`${OTHER_ORIGIN}/`);
  // Not a page to come back to: Back leaves, it does not bounce.
  expect(await page.evaluate(() => window.history.length)).toBeLessThanOrEqual(2);
  await member.close();

  // Signed out, a workspace has nothing public: the sign-in form, at `/`.
  const visitor = await browser.newContext();
  const outside = await visitor.newPage();
  await outside.goto(`${OTHER_ORIGIN}/`);
  // …which on a custom domain is the door through the platform (B135).
  await expect(outside.getByTestId("signin-elsewhere")).toBeVisible();
  await expect(outside).toHaveURL(`${OTHER_ORIGIN}/`);
  await visitor.close();

  // 2. The domain is one app's.
  await forget(OTHER_HOST);
  const one = await claim(api, workspaceId, OTHER_HOST, appId);
  expect(one.status(), await one.text()).toBe(201);
  await verifiedInDb(((await one.json()) as { id: string }).id);

  const again = await browser.newContext({ storageState: onOtherHost });
  const inApp = await again.newPage();
  await inApp.goto(`${OTHER_ORIGIN}/`);
  await expect(inApp.getByTestId("app-front")).toBeVisible();
  await expect(inApp).toHaveURL(new RegExp(`^${OTHER_ORIGIN}/(\\?.*)?$`));
  await again.close();

  // 3. The app is opened to visitors: somebody with no account lands on it.
  const opened = await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { open: true },
  });
  expect(opened.ok(), await opened.text()).toBeTruthy();
  const stranger = await browser.newContext();
  const publicPage = await stranger.newPage();
  // At the address the public page has on its own domain (B122).
  await publicPage.goto(`${OTHER_ORIGIN}/`);
  await expect(publicPage).toHaveURL(`${OTHER_ORIGIN}/open`);
  // And again, now that this browser knows what the host is: `/` is read
  // straight away as the app (B121), and the app is still not what a visitor
  // is shown.
  await publicPage.goto(`${OTHER_ORIGIN}/`);
  await expect(publicPage).toHaveURL(`${OTHER_ORIGIN}/open`);
  await stranger.close();
});

/**
 * B121 — under a custom domain, an address leaves out the workspace (and the
 * app) the domain already names.
 *
 * The cases that matter are the arrivals, not the clicks: a link somebody
 * copied out of their address bar is opened by a colleague whose browser has
 * never asked what this host is, so the router meets `/a/patients/…` as a
 * path no route matches and has to find out before it says "not found".
 */
test("an address on a custom domain leaves out what the domain names", async ({ browser }) => {
  const { api, workspaceId } = await freshApp();
  const patients = await createApp(api, workspaceId, "Patients");
  const visits = await createTable(api, workspaceId, patients.id, "Home Visits");
  const longTable = `/w/${workspaceId}/a/${patients.id}/t/${visits.id}`;
  const state = await api.storageState();
  const onOtherHost = {
    ...state,
    cookies: state.cookies.map((cookie) => ({ ...cookie, domain: OTHER_HOST })),
  };
  const onTheTable = (page: Page) => page.getByTestId("breadcrumbs").getByText("Home Visits");

  // 1. The domain is the workspace's.
  const whole = await claim(api, workspaceId, OTHER_HOST);
  expect(whole.status(), await whole.text()).toBe(201);
  await verifiedInDb(((await whole.json()) as { id: string }).id);

  const member = await browser.newContext({ storageState: onOtherHost });
  const page = await member.newPage();
  await page.goto(`${OTHER_ORIGIN}/`);
  await expect(page.getByRole("link", { name: "Patients" }).first()).toBeVisible();
  await expect(page).toHaveURL(`${OTHER_ORIGIN}/`);

  // The long address still opens the page, and the bar then shows the short one.
  await page.goto(`${OTHER_ORIGIN}${longTable}`);
  await expect(onTheTable(page)).toBeVisible();
  await expect(page).toHaveURL(`${OTHER_ORIGIN}/a/patients/t/home-visits`);
  // The links on the page are short too: that is what "copy link" copies.
  await expect(
    page
      .getByRole("navigation", { name: /data types/i })
      .getByRole("link", { name: /Home Visits/ }),
  ).toHaveAttribute("href", "/a/patients/t/home-visits");

  await page.reload();
  await expect(onTheTable(page)).toBeVisible();
  await expect(page).toHaveURL(`${OTHER_ORIGIN}/a/patients/t/home-visits`);

  await page.goto(`${OTHER_ORIGIN}/settings`);
  await expect(page.getByRole("heading", { name: "Workspace settings" })).toBeVisible();
  await expect(page).toHaveURL(`${OTHER_ORIGIN}/settings`);
  await member.close();

  // A colleague opens the copied link in a browser that has never been here.
  const colleague = await browser.newContext({ storageState: onOtherHost });
  const arrived = await colleague.newPage();
  await arrived.goto(`${OTHER_ORIGIN}/a/patients/t/home-visits`);
  await expect(onTheTable(arrived)).toBeVisible();
  await expect(arrived).toHaveURL(`${OTHER_ORIGIN}/a/patients/t/home-visits`);
  await colleague.close();

  // Signed out, the same link asks who they are and keeps its address.
  const visitor = await browser.newContext();
  const outside = await visitor.newPage();
  await outside.goto(`${OTHER_ORIGIN}/a/patients/t/home-visits`);
  // …which on a custom domain is the door through the platform (B135).
  await expect(outside.getByTestId("signin-elsewhere")).toBeVisible();
  await expect(outside).toHaveURL(`${OTHER_ORIGIN}/a/patients/t/home-visits`);
  await visitor.close();

  // On the platform's own host nothing is shortened, and the short words name nothing.
  const home = await browser.newContext({ storageState: state });
  const own = await home.newPage();
  await own.goto(longTable);
  await expect(onTheTable(own)).toBeVisible();
  await expect(own).toHaveURL(/\/w\/[^/]+\/a\/patients\/t\/home-visits$/);
  await own.goto("/a/patients/t/home-visits");
  await expect(own.getByTestId("not-found")).toBeVisible();
  await home.close();

  // 2. The domain is one app's.
  await forget(OTHER_HOST);
  const one = await claim(api, workspaceId, OTHER_HOST, patients.id);
  expect(one.status(), await one.text()).toBe(201);
  await verifiedInDb(((await one.json()) as { id: string }).id);

  const again = await browser.newContext({ storageState: onOtherHost });
  const inApp = await again.newPage();
  await inApp.goto(`${OTHER_ORIGIN}${longTable}`);
  await expect(onTheTable(inApp)).toBeVisible();
  // The long address was opened before anything asked what this host is, so
  // it is still long. The front door is where that is learned…
  await inApp.goto(`${OTHER_ORIGIN}/`);
  await expect(inApp.getByTestId("app-front")).toBeVisible();
  await expect(inApp).toHaveURL(new RegExp(`^${OTHER_ORIGIN}/(\\?.*)?$`));
  // …and from then on the app's addresses leave out the app as well.
  await inApp.goto(`${OTHER_ORIGIN}${longTable}`);
  await expect(onTheTable(inApp)).toBeVisible();
  await expect(inApp).toHaveURL(`${OTHER_ORIGIN}/t/home-visits`);
  await inApp.reload();
  await expect(onTheTable(inApp)).toBeVisible();
  await expect(inApp).toHaveURL(`${OTHER_ORIGIN}/t/home-visits`);

  // The rest of the workspace is not what this host names: reachable, in full.
  await inApp.goto(`${OTHER_ORIGIN}/w/${workspaceId}/settings`);
  await expect(inApp.getByRole("heading", { name: "Workspace settings" })).toBeVisible();
  await expect(inApp).toHaveURL(new RegExp(`^${OTHER_ORIGIN}/w/[^/]+/settings$`));
  // …and a workspace's short address is not read as one here.
  await inApp.goto(`${OTHER_ORIGIN}/a/patients`);
  await expect(inApp.getByTestId("not-found")).toBeVisible();
  await again.close();
});

/**
 * B122 — the public pages are shortened too, and the server says the same.
 *
 * Two readers, and they have to agree. A visitor's browser is handed the web
 * app and reads `/open` through the same translation as B121. A link-preview
 * crawler is handed the server's own page for that path (the proxy sends it
 * there), and the canonical link on it is an address the web app must then
 * be able to open. So both are asked here, on each kind of domain.
 *
 * The server is asked on `127.0.0.1:3001` directly, as `public-seo.spec.ts`
 * asks it on `localhost:3001`: in production the proxy sends those paths to
 * it with the visitor's `Host` unchanged.
 */
test("a public page has a short address on a custom domain, to a visitor and to a crawler", async ({
  browser,
}) => {
  const { api, workspaceId } = await freshApp();
  const hours = await createApp(api, workspaceId, "Opening Hours");
  const office = await createApp(api, workspaceId, "Back Office");
  const opened = await api.patch(`/api/workspaces/${workspaceId}/applications/${hours.id}`, {
    data: { open: true, config: { description: "When we are open" } },
  });
  expect(opened.ok(), await opened.text()).toBeTruthy();

  const long = `/open/${workspaceId}/${hours.id}`;
  const domainOrigin = `http://${OTHER_HOST}:3001`;
  const onDomain = await pwRequest.newContext({ baseURL: domainOrigin });
  const onPlatform = await pwRequest.newContext({ baseURL: API_BASE });
  const text = async (context: typeof onDomain, path: string) => (await context.get(path)).text();
  const status = async (context: typeof onDomain, path: string) =>
    (await context.get(path)).status();
  const locations = (xml: string) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!);
  const heading = (page: Page) => page.getByRole("heading", { name: "Opening Hours" });

  // 1. The domain is the app's.
  const one = await claim(api, workspaceId, OTHER_HOST, hours.id);
  expect(one.status(), await one.text()).toBe(201);
  await verifiedInDb(((await one.json()) as { id: string }).id);

  // A crawler: the short address has a preview, and it is the canonical one.
  const preview = await text(onDomain, "/open");
  expect(preview).toContain(`<meta property="og:title" content="Opening Hours — Simitless">`);
  expect(preview).toContain(`content="When we are open"`);
  expect(preview).toContain(`rel="canonical" href="${domainOrigin}/en/open"`);
  expect(await text(onDomain, "/fr/open")).toContain(
    `rel="canonical" href="${domainOrigin}/fr/open"`,
  );
  // The long address on that host is the same page, and says where it lives.
  expect(await text(onDomain, long)).toContain(`rel="canonical" href="${domainOrigin}/en/open"`);
  expect(await text(onDomain, "/portal")).toContain(
    `rel="canonical" href="${domainOrigin}/en/portal"`,
  );
  // A workspace's short spelling names nothing on an app's domain.
  expect(await status(onDomain, `/open/${hours.slug}`)).toBe(404);

  // On the platform's own host nothing has moved, and the short ones are nothing.
  expect(await text(onPlatform, long)).toMatch(
    new RegExp(`rel="canonical" href="http://localhost:5173/en/open/[^/"]+/${hours.slug}"`),
  );
  expect(await status(onPlatform, "/open")).toBe(404);
  expect(await status(onPlatform, "/portal")).toBe(404);
  expect(await status(onPlatform, `/open/${hours.slug}`)).toBe(404);

  // robots.txt and the sitemap are this domain's own: its one open app, at
  // its address here, and neither the platform's pages nor anybody else's.
  expect(await text(onDomain, "/robots.txt")).toContain(`Sitemap: ${domainOrigin}/sitemap.xml`);
  const appSitemap = locations(await text(onDomain, "/sitemap.xml"));
  expect(appSitemap.length).toBeGreaterThan(0);
  for (const loc of appSitemap) expect(loc).toMatch(new RegExp(`^${domainOrigin}/[a-z]+/open$`));
  expect(await text(onPlatform, "/robots.txt")).toContain(
    "Sitemap: http://localhost:5173/sitemap.xml",
  );

  // A visitor, in a browser that has never been to this host.
  const visitor = await browser.newContext();
  const page = await visitor.newPage();
  await page.goto(`${OTHER_ORIGIN}/open`);
  await expect(heading(page)).toBeVisible();
  await expect(page).toHaveURL(`${OTHER_ORIGIN}/open`);
  // The long address still opens it, and the bar then shows the short one.
  await page.goto(`${OTHER_ORIGIN}${long}`);
  await expect(heading(page)).toBeVisible();
  await expect(page).toHaveURL(`${OTHER_ORIGIN}/open`);
  // The one page under it.
  await page.goto(`${OTHER_ORIGIN}/open/legal`);
  await expect(page.getByRole("heading", { name: /terms/i }).first()).toBeVisible();
  await expect(page).toHaveURL(`${OTHER_ORIGIN}/open/legal`);
  await visitor.close();

  // 2. The domain is the workspace's.
  await forget(OTHER_HOST);
  const whole = await claim(api, workspaceId, OTHER_HOST);
  expect(whole.status(), await whole.text()).toBe(201);
  await verifiedInDb(((await whole.json()) as { id: string }).id);

  const named = await text(onDomain, `/open/${hours.slug}`);
  expect(named).toContain(`<meta property="og:title" content="Opening Hours — Simitless">`);
  expect(named).toContain(`rel="canonical" href="${domainOrigin}/en/open/${hours.slug}"`);
  expect(await text(onDomain, long)).toContain(
    `rel="canonical" href="${domainOrigin}/en/open/${hours.slug}"`,
  );
  // An app's short spelling names nothing here, and a private app is not found.
  expect(await status(onDomain, "/open")).toBe(404);
  expect(await status(onDomain, `/open/${office.slug}`)).toBe(404);

  // The sitemap: the workspace's open apps by name, and only those.
  const workspaceSitemap = locations(await text(onDomain, "/sitemap.xml"));
  expect(workspaceSitemap.length).toBeGreaterThan(0);
  for (const loc of workspaceSitemap) {
    expect(loc).toMatch(new RegExp(`^${domainOrigin}/[a-z]+/open/${hours.slug}$`));
  }

  const second = await browser.newContext();
  const arrived = await second.newPage();
  await arrived.goto(`${OTHER_ORIGIN}/open/${hours.slug}`);
  await expect(heading(arrived)).toBeVisible();
  await expect(arrived).toHaveURL(`${OTHER_ORIGIN}/open/${hours.slug}`);
  await arrived.goto(`${OTHER_ORIGIN}${long}`);
  await expect(heading(arrived)).toBeVisible();
  await expect(arrived).toHaveURL(`${OTHER_ORIGIN}/open/${hours.slug}`);
  await second.close();

  // On the platform's own host the short address is a page that does not exist.
  const home = await browser.newContext();
  const own = await home.newPage();
  await own.goto(`/open/${hours.slug}`);
  await expect(own.getByTestId("not-found")).toBeVisible();
  await own.goto(long);
  await expect(heading(own)).toBeVisible();
  await expect(own).toHaveURL(new RegExp(`/open/[^/]+/${hours.slug}$`));
  await home.close();

  await onDomain.dispose();
  await onPlatform.dispose();
});

test("workspace settings lists every domain and what it opens, and adds one for the workspace", async ({
  browser,
}) => {
  const { api, workspaceId, appId } = await freshApp();
  const forApp = named("shop");
  const claimed = await claim(api, workspaceId, forApp, appId);
  expect(claimed.status()).toBe(201);
  const appDomain = (await claimed.json()) as { id: string; pointAt: string | null };
  // B119 — the answer to a claim, and every row after it, says what to point
  // the domain at: here, the test deployment's own name, since nothing else
  // is configured.
  expect(appDomain.pointAt).toBe("localhost");
  const listed = (await (await api.get(`/api/workspaces/${workspaceId}/domains`)).json()) as {
    pointAt: string | null;
  }[];
  expect(listed.map((row) => row.pointAt)).toEqual(["localhost"]);

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/settings`);
  await openSettingsSection(page, /Custom domains/);
  const section = page.getByTestId("workspace-domains");

  // The app's domain is here too, with the app it opens.
  const existing = section.getByTestId("custom-domain").filter({ hasText: forApp });
  await expect(existing).toContainText("Opens");
  await expect(existing).toContainText("pending");

  // One for the whole workspace: the choice is the first in the list.
  const forWorkspace = named("team");
  await section.getByLabel("Domain name").fill(forWorkspace);
  await expect(section.getByTestId("domain-target")).toHaveValue("");
  await section.getByRole("button", { name: "Add domain" }).click();
  const added = section.getByTestId("custom-domain").filter({ hasText: forWorkspace });
  await expect(added).toContainText("The whole workspace");
  // What to put in DNS is shown until it is proved.
  await expect(added).toContainText(`_simitless-challenge.${forWorkspace}`);
  // B119 — and the other half of the job, which the screen never named: the
  // record that points the domain here, as something to copy.
  const pointAt = added.getByTestId("domain-point-at");
  await expect(pointAt).toContainText("CNAME");
  await expect(pointAt).toContainText(forWorkspace);
  await expect(pointAt).toContainText("localhost");
  await expect(pointAt).toContainText("ALIAS or ANAME record to localhost");
  // The two proofs are not equals, and the screen says which one lasts.
  await expect(added).toContainText("Leave this record in place");
  await expect(added).toContainText("The file only works until the domain points here");

  // Proved, the instructions for proving go, and the record to keep stays named.
  await verifiedInDb(appDomain.id);
  await page.reload();
  await openSettingsSection(page, /Custom domains/);
  const proved = section.getByTestId("custom-domain").filter({ hasText: forApp });
  await expect(proved).toContainText("verified");
  await expect(proved).not.toContainText("Leave this record in place");
  await expect(proved.getByTestId("domain-point-at")).toContainText(
    `Keep the TXT record, which is checked every day: _simitless-challenge.${forApp}`,
  );
  await expect(proved.getByTestId("domain-point-at")).toContainText("localhost");

  await added.getByRole("button", { name: "Remove" }).click();
  await expect(section.getByTestId("custom-domain").filter({ hasText: forWorkspace })).toHaveCount(
    0,
  );

  await context.close();
});

/**
 * B117 — a custom domain is not sold, and what bounds it is a count: ten a
 * workspace unless an operator or a plan says otherwise. Every claimed name
 * can have a certificate ordered for it, out of an allowance the whole
 * deployment shares.
 */
test("a workspace is refused one domain more than its limit, and told the numbers", async () => {
  const { api, workspaceId, appId } = await freshApp();

  // The default, with nothing configured: ten, proved or not.
  const claimed: string[] = [];
  for (let made = 0; made < 10; made++) {
    const domain = named(`n${made}`);
    const response = await claim(api, workspaceId, domain, made % 2 ? appId : null);
    expect(response.status(), await response.text()).toBe(201);
    claimed.push(((await response.json()) as { id: string }).id);
  }
  const eleventh = await claim(api, workspaceId, named("n10"));
  expect(eleventh.status()).toBe(403);
  expect(((await eleventh.json()) as { error: string }).error).toContain(
    "has 10 custom domains, and its limit is 10",
  );
  // The app's own door is the same limit, not a way round it.
  const byApp = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/domains`, {
    data: { domain: named("n11") },
  });
  expect(byApp.status()).toBe(403);

  // Removing one makes room for one.
  expect((await api.delete(`/api/workspaces/${workspaceId}/domains/${claimed[0]}`)).status()).toBe(
    204,
  );
  const again = named("again");
  expect((await claim(api, workspaceId, again)).status()).toBe(201);
  // Claiming a pending domain of one's own again is not one more domain.
  expect((await claim(api, workspaceId, again, appId)).status()).toBe(201);

  // An operator raises one workspace without touching the deployment…
  const setQuota = (quota: number) =>
    control(
      (sql) =>
        sql`UPDATE workspaces SET settings = coalesce(settings, '{}'::jsonb) || ${sql.json({ quotaCustomDomains: quota })} WHERE id = ${workspaceId}`,
    );
  await setQuota(11);
  expect((await claim(api, workspaceId, named("raised"))).status()).toBe(201);
  expect((await claim(api, workspaceId, named("over"))).status()).toBe(403);
  // …and zero is no limit at all.
  await setQuota(0);
  expect((await claim(api, workspaceId, named("free"))).status()).toBe(201);

  // Somebody else's workspace has its own ten.
  const other = await freshApp();
  expect((await claim(other.api, other.workspaceId, named("theirs"))).status()).toBe(201);
});

/**
 * B123 — an app's domains go when the app does.
 *
 * Nothing in the database ties a domain to its app (the app is in the
 * workspace's data database, the domain in the control one), so deleting the
 * app left the name behind: still verified, still an origin allowed to carry
 * a session, still counted against the workspace's ten, and claimable by
 * nobody.
 */
test("deleting an app takes its domains with it, and nobody else's", async () => {
  const { api, workspaceId, appId } = await freshApp();
  const doomed = await createApp(api, workspaceId);
  const ofDoomed = named("doomed");
  const ofKept = named("kept");
  const ofWorkspace = named("team");
  for (const [domain, app] of [
    [ofDoomed, doomed.id],
    [ofKept, appId],
    [ofWorkspace, null],
  ] as const) {
    const claimed = await claim(api, workspaceId, domain, app);
    expect(claimed.status(), await claimed.text()).toBe(201);
    await verifiedInDb(((await claimed.json()) as { id: string }).id);
  }

  // The server keeps the list of allowed origins for a minute, and
  // `verifiedInDb` wrote behind its back. Removing a domain through the API
  // drops that list, which is all this throwaway is for.
  const throwaway = await claim(api, workspaceId, named("throwaway"));
  const throwawayId = ((await throwaway.json()) as { id: string }).id;
  expect((await api.delete(`/api/workspaces/${workspaceId}/domains/${throwawayId}`)).status()).toBe(
    204,
  );
  const mayCarryASession = async (domain: string) => {
    // B158 — asked on the domain itself, the only host its pages talk to.
    const response = await api.get("/api/health", {
      headers: { Origin: `https://${domain}`, Host: domain },
    });
    return response.headers()["access-control-allow-origin"] === `https://${domain}`;
  };
  expect(await mayCarryASession(ofDoomed)).toBe(true);

  expect(
    (await api.delete(`/api/workspaces/${workspaceId}/applications/${doomed.id}`)).status(),
  ).toBe(204);

  // Gone from the workspace's list, with the other app's and the workspace's own left.
  const listed = (await (await api.get(`/api/workspaces/${workspaceId}/domains`)).json()) as {
    domain: string;
  }[];
  expect(listed.map((row) => row.domain).sort()).toEqual([ofKept, ofWorkspace].sort());
  // Not a custom domain any more: no front door, and no certificate offered.
  expect((await resolve(api, `host=${ofDoomed}`)).status).toBe(404);
  expect((await resolve(api, `domain=${ofDoomed}`)).status).toBe(404);
  expect((await resolve(api, `host=${ofKept}`)).body.matched).toBe(true);
  expect((await resolve(api, `host=${ofWorkspace}`)).body.matched).toBe(true);
  // And at once, not when the minute is up: no session may come from it.
  expect(await mayCarryASession(ofDoomed)).toBe(false);
  expect(await mayCarryASession(ofKept)).toBe(true);

  // The name is free again, for anybody.
  const other = await freshApp();
  expect((await claim(other.api, other.workspaceId, ofDoomed)).status()).toBe(201);
});

/**
 * What the maker is told before they do it. A domain is the one thing an
 * app has that other people hold, and the confirmation used to ask about
 * "ALL of its data" and say nothing of the address.
 */
test("deleting an app asks first, naming the custom domains that go with it", async ({
  browser,
}) => {
  const { api, workspaceId, appId } = await freshApp();
  const first = named("shop");
  const second = named("orders");
  for (const domain of [first, second]) {
    const claimed = await claim(api, workspaceId, domain, appId);
    expect(claimed.status(), await claimed.text()).toBe(201);
  }
  // Somebody else's: a second app's domain is not this one's to lose.
  const other = await createApp(api, workspaceId);
  const ofOther = named("other");
  expect((await claim(api, workspaceId, ofOther, other.id)).status()).toBe(201);

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  const asked: string[] = [];
  // Read, and answered no: the app and its domains are still there after.
  page.on("dialog", (dialog) => {
    asked.push(dialog.message());
    void dialog.dismiss();
  });
  const openSettings = async (app: string) => {
    await page.goto(`/w/${workspaceId}/a/${app}`);
    await page
      .getByRole("navigation", { name: /data types/i })
      .getByRole("button", { name: /Settings/ })
      .click();
    await expect(page.getByTestId("custom-domains")).toBeVisible();
  };
  /**
   * What "Delete this app" asks. Until the app's domains have been read the
   * question is the general one, so it is asked again until it is not: the
   * answer is no every time.
   */
  const question = async () => {
    await page.getByRole("button", { name: "Delete this app" }).click();
    return asked.at(-1) ?? "";
  };

  await openSettings(appId);
  // The standing warning says it in general…
  await expect(page.getByText(/along with any custom domain that opens it/)).toBeVisible();
  // …and the question by name: this app's, both of them, and nobody else's.
  await expect.poll(question).toContain(first);
  const byName = asked.at(-1) ?? "";
  expect(byName).toContain(first);
  expect(byName).toContain(second);
  expect(byName).not.toContain(ofOther);
  expect(byName).toContain("will stop working");

  // An app with none is asked what it always was.
  const plain = await createApp(api, workspaceId);
  await openSettings(plain.id);
  await expect
    .poll(question)
    .toMatch(/^Really delete ".*" and ALL of its data\? This cannot be undone\.$/);

  // Nothing was deleted by asking.
  const still = (await (await api.get(`/api/workspaces/${workspaceId}/domains`)).json()) as {
    domain: string;
  }[];
  expect(still.map((each) => each.domain)).toEqual(
    expect.arrayContaining([first, second, ofOther]),
  );
  await context.close();
});

/**
 * B128 — "verified" is that the name is theirs; whether it opens anything is
 * a second fact, and the screen now says it.
 *
 * The check itself asks the name over HTTPS, which a test run has no name
 * for, so `reachInDb` writes what a check records — as `verifiedInDb` does
 * for the proof — and the check's own reasoning has unit tests
 * (`domainReach.test.ts`). What is asked for real here is the other end: the
 * route a domain answers the check with.
 */
const reachInDb = (domainId: string, error: string | null) =>
  control(
    (sql) =>
      sql`UPDATE custom_domains SET reach_checked_at = now(), reach_error = ${error} WHERE id = ${domainId}`,
  );

test("a proved domain says whether this site answers on it yet", async ({ browser }) => {
  const { api, workspaceId } = await freshApp();
  const domain = named("shop");
  const claimed = await claim(api, workspaceId, domain);
  expect(claimed.status(), await claimed.text()).toBe(201);
  const row = (await claimed.json()) as { id: string };
  await verifiedInDb(row.id);

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  const entry = page
    .getByTestId("workspace-domains")
    .getByTestId("custom-domain")
    .filter({ hasText: domain });
  const open = async () => {
    await page.goto(`/w/${workspaceId}/settings`);
    await openSettingsSection(page, /Custom domains/);
    await expect(entry).toContainText("verified");
  };

  // Proved, and nobody has asked the name yet: neither answer is claimed,
  // and the way to find out is offered.
  await open();
  await expect(entry.getByTestId("domain-live")).toHaveCount(0);
  await expect(entry.getByTestId("domain-not-reaching")).toHaveCount(0);
  await expect(entry.getByRole("button", { name: "Re-check" })).toBeVisible();

  // Asked, and this site did not answer: said plainly, with the reason, the
  // record to add still on the row, and the proof untouched.
  await reachInDb(row.id, "no answer from the name: getaddrinfo ENOTFOUND");
  await open();
  await expect(entry.getByTestId("domain-not-reaching")).toHaveText("not pointing here yet");
  await expect(entry.getByTestId("domain-reach")).toContainText(
    "This name is yours, but this site does not answer on it yet",
  );
  await expect(entry.getByTestId("domain-reach")).toContainText(
    "Last check: no answer from the name: getaddrinfo ENOTFOUND",
  );
  await expect(entry.getByTestId("domain-point-at")).toContainText("CNAME");
  await expect(entry.getByRole("button", { name: "Re-check" })).toBeVisible();
  const listed = (await (await api.get(`/api/workspaces/${workspaceId}/domains`)).json()) as {
    verifiedAt: string | null;
    reachError: string | null;
  }[];
  expect(listed[0]?.verifiedAt).not.toBeNull();
  expect(listed[0]?.reachError).toContain("no answer");

  // Asked, and it did: the job is finished, and nothing more is offered.
  await reachInDb(row.id, null);
  await open();
  await expect(entry.getByTestId("domain-live")).toContainText("live");
  await expect(entry.getByTestId("domain-not-reaching")).toHaveCount(0);
  await expect(entry.getByTestId("domain-reach")).toHaveCount(0);
  await expect(entry.getByRole("button", { name: "Re-check" })).toHaveCount(0);
  await context.close();

  // The other end: what a domain answers the check with. Only on a name that
  // is a verified domain here, and never on the platform's own.
  const onDomain = await pwRequest.newContext({ baseURL: `http://${OTHER_HOST}:3001` });
  const onPlatform = await pwRequest.newContext({ baseURL: API_BASE });
  const reach = "/api/public/domain/reach";
  expect((await onDomain.get(reach)).status()).toBe(404);
  const here = await claim(api, workspaceId, OTHER_HOST);
  expect(here.status(), await here.text()).toBe(201);
  // Claimed is not proved.
  expect((await onDomain.get(reach)).status()).toBe(404);
  await verifiedInDb(((await here.json()) as { id: string }).id);
  const answered = await onDomain.get(reach);
  expect(answered.status()).toBe(200);
  expect(answered.headers()["content-type"]).toContain("text/plain");
  expect(await answered.text()).toMatch(/^[0-9a-f]{64}$/);
  expect((await onPlatform.get(reach)).status()).toBe(404);
  await onDomain.dispose();
  await onPlatform.dispose();
});

/**
 * B130 — a session made on a custom domain is good for that domain's
 * workspace, and for nothing else.
 *
 * The hostname is the tenant's. Whoever answers on it can collect the cookie
 * a visitor's browser sends, so what that cookie is worth has to stop at the
 * tenant's own workspace — including when it is carried to the platform's
 * own host, which is the whole of the attack.
 */
/**
 * A session on the custom domain for whoever `platform` is signed in as, made
 * the way the product makes one: the domain begins, the platform hands over,
 * the domain accepts (B134). The steps themselves are tried one by one in
 * the hand-over's own test below; this is for tests that only need the
 * session.
 */
async function signInOnDomain(
  platform: APIRequestContext,
  /** A browser that has been there before; a new one when left out. */
  browser?: APIRequestContext,
): Promise<APIRequestContext> {
  const onDomain =
    browser ?? (await pwRequest.newContext({ baseURL: `http://${OTHER_HOST}:3001` }));
  const begun = await onDomain.get("/api/auth/domain/begin?to=%2F", { maxRedirects: 0 });
  const ask = new URL(begun.headers().location ?? "").searchParams;
  const handed = await platform.post("/api/handover", {
    data: { domain: ask.get("domain"), state: ask.get("state"), to: ask.get("to"), agreed: true },
    headers: { origin: "http://localhost:5173" },
  });
  expect(handed.status(), await handed.text()).toBe(200);
  const { pathname, search } = new URL(((await handed.json()) as { go: string }).go);
  const accepted = await onDomain.get(`${pathname}${search}`, { maxRedirects: 0 });
  expect(accepted.headers().location, "the hand-over was refused").toBe("/");
  return onDomain;
}

test("a session made on a custom domain reaches that domain's workspace and nothing else", async ({
  browser,
}) => {
  const { api, email, password, workspaceId } = await freshApp();
  // The same person, in a second workspace the domain has nothing to do with.
  const elsewhere = await createWorkspace(api);
  const claimed = await claim(api, workspaceId, OTHER_HOST);
  expect(claimed.status(), await claimed.text()).toBe(201);
  await verifiedInDb(((await claimed.json()) as { id: string }).id);

  // Signed in on the domain the way a member is: through the platform
  // (B134). A password is not taken there (B135).
  const onDomain = await signInOnDomain(api);

  // The same session, carried to the platform's own host by somebody who
  // collected the cookie. It must be worth exactly as much there.
  const cookie = (await onDomain.storageState()).cookies
    .map((entry) => `${entry.name}=${entry.value}`)
    .join("; ");
  const carried = await pwRequest.newContext({
    baseURL: API_BASE,
    extraHTTPHeaders: { cookie },
  });

  for (const [where, context] of [
    ["on the domain", onDomain],
    ["carried to the platform's host", carried],
  ] as const) {
    const status = async (path: string) => (await context.get(path)).status();
    // What it says about itself.
    const session = (await (await context.get("/api/auth/get-session")).json()) as {
      session: { scopeWorkspaceId: string | null; scopeDomain: string | null };
    };
    expect(session.session.scopeWorkspaceId, where).toBe(workspaceId);
    expect(session.session.scopeDomain, where).toBe(OTHER_HOST);

    // Inside its workspace: as before.
    expect(await status(`/api/workspaces/${workspaceId}/applications`), where).toBe(200);
    // "My workspaces" is that one.
    const mine = (await (await context.get("/api/workspaces")).json()) as { id: string }[];
    expect(
      mine.map((row) => row.id),
      where,
    ).toEqual([workspaceId]);
    // What draws a page is still there.
    expect(await status("/api/me/prefs"), where).toBe(200);
    // It may read whether it has to prove itself again before an export, so
    // that the page can say so (B136). Giving the proof is refused below,
    // with the rest of what manages the account.
    expect(await status("/api/me/step-up"), where).toBe(200);

    // Another workspace of the very same person: refused.
    expect(await status(`/api/workspaces/${elsewhere.id}/applications`), where).toBe(403);
    expect(await status(`/api/workspaces/${elsewhere.id}`), where).toBe(403);
    // The account, and everything else that is not a workspace: refused.
    for (const path of [
      "/api/me/tokens",
      "/api/me/devices",
      "/api/me/emails",
      "/api/notifications",
      "/api/invitations",
      "/api/admin/stats",
    ]) {
      expect(await status(path), `${where}: ${path}`).toBe(403);
    }
    expect(
      (await context.post("/api/workspaces", { data: { name: "Another" } })).status(),
      where,
    ).toBe(403);
    expect(
      (await context.post("/api/me/tokens", { data: { name: "a way back in" } })).status(),
      where,
    ).toBe(403);
    // The auth library's own routes, which never pass the ordinary check:
    // the ones that would turn this session into a whole one. Each is
    // refused *as confined*, not for some reason of the library's own.
    const refusedAsConfined = async (response: APIResponse) => {
      expect(response.status(), `${where}: ${response.url()}`).toBe(403);
      expect(((await response.json()) as { confined?: boolean }).confined, response.url()).toBe(
        true,
      );
    };
    await refusedAsConfined(await context.post("/api/me/step-up", { data: { code: "000000" } }));
    await refusedAsConfined(
      await context.post("/api/auth/change-password", {
        data: { currentPassword: password, newPassword: "Another-passw0rd-entirely" },
      }),
    );
    await refusedAsConfined(
      await context.post("/api/auth/change-email", { data: { newEmail: "taken@example.test" } }),
    );
    await refusedAsConfined(await context.get("/api/auth/list-sessions"));
    await refusedAsConfined(await context.post("/api/auth/revoke-other-sessions", { data: {} }));
    await refusedAsConfined(await context.post("/api/auth/delete-user", { data: { password } }));
    await refusedAsConfined(
      await context.post("/api/auth/two-factor/enable", { data: { password } }),
    );
    await refusedAsConfined(await context.get("/api/me/tokens"));
  }

  // In a browser on the domain: the workspace opens, and what is about the
  // account is not drawn to be refused — it says where the account is.
  const browsing = await browser.newContext({ storageState: await onDomain.storageState() });
  const page = await browsing.newPage();
  await page.goto(`${OTHER_ORIGIN}/`);
  await expect(page.getByRole("button", { name: "Sign out" }).first()).toBeVisible();
  await expect(page).toHaveURL(`${OTHER_ORIGIN}/`);
  await expect(page.getByTestId("not-found")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Notifications" })).toHaveCount(0);
  for (const path of ["/account", "/notifications", "/admin"]) {
    await page.goto(`${OTHER_ORIGIN}${path}`);
    const panel = page.getByTestId("account-elsewhere");
    await expect(panel, path).toContainText("Your account is managed on localhost:5173");
    await expect(panel, path).toContainText(`${OTHER_HOST} is the address of one workspace`);
    await expect(panel.getByRole("link"), path).toHaveAttribute(
      "href",
      "http://localhost:5173/account",
    );
  }
  await browsing.close();
  // On the platform's own host the same pages are the pages.
  const ordinary = await browser.newContext({ storageState: await api.storageState() });
  const own = await ordinary.newPage();
  await own.goto("/account");
  await expect(own.getByRole("button", { name: "Notifications" })).toBeVisible();
  await expect(own.getByTestId("account-elsewhere")).toHaveCount(0);
  await ordinary.close();

  // A session made on the platform's own host is what it always was.
  expect((await api.get(`/api/workspaces/${elsewhere.id}/applications`)).status()).toBe(200);
  expect((await api.get("/api/me/tokens")).status()).toBe(200);
  const whole = (await (await api.get("/api/auth/get-session")).json()) as {
    session: { scopeWorkspaceId?: string | null };
  };
  expect(whole.session.scopeWorkspaceId ?? null).toBeNull();
  // …and the password nobody was allowed to change still signs in.
  const again = await pwRequest.newContext({ baseURL: API_BASE });
  expect((await again.post("/api/auth/sign-in/email", { data: { email, password } })).ok()).toBe(
    true,
  );

  // A confined session can end itself.
  // (As a browser on that host would ask: the auth library wants an origin
  // on a request that carries a cookie, and trusts a verified domain's. The
  // throwaway makes the server re-read its list of them, as in B123's test.)
  //
  // Both of its requests are held to their answers because the sign-out
  // below stands on them. It is the delete that drops the list, and it goes
  // to the same server process as the sign-out (:3001; the suite's second
  // server keeps a list of its own and is not asked), so while that is a 204
  // the sign-out cannot be refused for a list that had gone stale. Unchecked,
  // a delete turned away at the door would have left the next line to pass
  // or fail by how long ago the list was last read, and to read as a
  // regression in signing out.
  const throwaway = await claim(api, workspaceId, named("throwaway"));
  expect(throwaway.status(), await throwaway.text()).toBe(201);
  const throwawayId = ((await throwaway.json()) as { id: string }).id;
  expect((await api.delete(`/api/workspaces/${workspaceId}/domains/${throwawayId}`)).status()).toBe(
    204,
  );
  // The origin is the one a browser on that page sends, port and all (B140).
  // Without the port it is trusted too, but only outside production. And the
  // host is the page's too (B158): this context talks to the API on its own
  // port, where a browser goes through the web server, which keeps `Host`.
  const ended = await onDomain.post("/api/auth/sign-out", {
    data: {},
    headers: { origin: OTHER_ORIGIN, host: new URL(OTHER_ORIGIN).host },
  });
  expect(ended.ok(), `${ended.status()} ${await ended.text()}`).toBeTruthy();
  expect((await onDomain.get(`/api/workspaces/${workspaceId}/applications`)).status()).toBe(401);
  // …and that ends it everywhere it was carried to.
  expect((await carried.get(`/api/workspaces/${workspaceId}/applications`)).status()).toBe(401);

  await onDomain.dispose();
  await carried.dispose();
  await again.dispose();
});

/**
 * B133 — a portal's sign-in link goes to the portal's own domain, and is
 * worth a session for that domain's workspace wherever it is presented.
 *
 * The email itself is not read here: with no mail server in a test run the
 * message goes to the server's log, and what it says is unit-tested
 * (`domainLink.test.ts`). What is read is the token, from where the auth
 * library keeps it, and the link is then followed as the email writes it.
 */
const tokenFor = async (email: string) => {
  const rows = await control(
    (sql) =>
      sql`SELECT identifier FROM verifications WHERE value LIKE ${`%${email}%`} ORDER BY created_at DESC LIMIT 1`,
  );
  // Kept as `magic-link:{token}`; the token is what the email carries.
  const identifier = (rows[0] as { identifier: string } | undefined)?.identifier ?? "";
  return identifier.replace(/^magic-link:/, "");
};

test("a portal's sign-in link lands on its own domain, and is worth no more anywhere else", async ({
  browser,
}) => {
  const { api, workspaceId } = await freshApp();
  const elsewhere = await createWorkspace(api);
  const portal = await createApp(api, workspaceId, "Client Area");
  const other = await createApp(api, workspaceId, "Back Office");
  for (const app of [portal, other]) {
    const enabled = await api.patch(`/api/workspaces/${workspaceId}/applications/${app.id}`, {
      data: { config: { portalSignup: true } },
    });
    expect(enabled.ok(), await enabled.text()).toBeTruthy();
  }
  const claimed = await claim(api, workspaceId, OTHER_HOST, portal.id);
  expect(claimed.status(), await claimed.text()).toBe(201);
  await verifiedInDb(((await claimed.json()) as { id: string }).id);

  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const ask = (context: APIRequestContext, appId: string, email: string) =>
    context.post(`/api/portal/${workspaceId}/${appId}/magic-link`, {
      data: { email, name: "Cass" },
    });
  const follow = (context: APIRequestContext, token: string) =>
    context.get(
      `/api/auth/magic-link/verify?token=${encodeURIComponent(token)}&callbackURL=%2Fportal`,
      { maxRedirects: 0 },
    );
  const sessionOf = async (context: APIRequestContext) =>
    (await (await context.get("/api/auth/get-session")).json()) as {
      user: { email: string };
      session: { scopeWorkspaceId: string | null; scopeDomain: string | null };
    };

  // 1. Asked for on the portal's own domain, followed there.
  const onDomain = await pwRequest.newContext({ baseURL: `http://${OTHER_HOST}:3001` });
  const customer = `cass-${stamp}@example.test`;
  expect((await ask(onDomain, portal.id, customer)).status()).toBe(202);
  const token = await tokenFor(customer);
  // The token says what it is for, in its own text.
  expect(token.startsWith(`sd1.${workspaceId}.`), token).toBe(true);
  const landed = await follow(onDomain, token);
  expect(landed.status(), await landed.text()).toBe(302);
  // On the portal's address on that host: relative, so it stays there.
  expect(landed.headers().location).toBe("/portal");
  const here = await sessionOf(onDomain);
  expect(here.user.email).toBe(customer);
  expect(here.session.scopeWorkspaceId).toBe(workspaceId);
  expect(here.session.scopeDomain).toBe(OTHER_HOST);
  // And it is a portal session that works: the customer claims their access.
  const access = await onDomain.post(`/api/portal/${workspaceId}/${portal.id}/claim`, {
    headers: { origin: `http://${OTHER_HOST}` },
  });
  expect(access.status(), await access.text()).toBeLessThan(300);
  expect((await onDomain.get(`/api/portal/${workspaceId}/${portal.id}/me`)).status()).toBe(200);
  // The email said which app, and was the one for a domain.
  const sent = await control(
    (sql) => sql`SELECT subject FROM email_log WHERE recipient = ${customer}`,
  );
  expect(sent.map((row) => (row as { subject: string }).subject)).toEqual([
    "Your sign-in link for Client Area",
  ]);
  // Used once.
  const again = await pwRequest.newContext({ baseURL: `http://${OTHER_HOST}:3001` });
  await follow(again, token);
  expect(await (await again.get("/api/auth/get-session")).json()).toBeNull();

  // In a browser, as the customer follows it from their mail: they end up
  // on the portal, on the domain they started from, signed in.
  const reader = `hal-${stamp}@example.test`;
  expect((await ask(onDomain, portal.id, reader)).status()).toBe(202);
  const inMail = `${OTHER_ORIGIN}/api/auth/magic-link/verify?token=${encodeURIComponent(
    await tokenFor(reader),
  )}&callbackURL=%2Fportal`;
  const mailbox = await browser.newContext();
  const page = await mailbox.newPage();
  await page.goto(inMail);
  await expect(page).toHaveURL(`${OTHER_ORIGIN}/portal`);
  // The portal itself, not its sign-in card: the card has a heading with the
  // app's name too, and is on screen for an instant while a first arrival's
  // access is claimed — an assertion on the name alone passes or fails by
  // which of the two it happens to catch. Only the portal offers the way out.
  await expect(page.getByRole("button", { name: "Log out" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Client Area");
  // Signed in there, as themselves, and for that workspace only.
  const inBrowser = (await (
    await mailbox.request.get(`${OTHER_ORIGIN}/api/auth/get-session`)
  ).json()) as { user: { email: string }; session: { scopeWorkspaceId: string | null } };
  expect(inBrowser.user.email).toBe(reader);
  expect(inBrowser.session.scopeWorkspaceId).toBe(workspaceId);
  // This one IS a sign-in, on this hostname, and is recorded as one (B58):
  // only a session handed over by the platform is not (B144).
  expect(await devicesInDb(reader)).toBe(1);
  await mailbox.close();

  // 2. A second link, collected on the way and presented to the platform's
  // own host instead. This is the whole of the attack: it must be worth the
  // same confined session there, and not the account.
  const victim = `dana-${stamp}@example.test`;
  expect((await ask(onDomain, portal.id, victim)).status()).toBe(202);
  const collected = await tokenFor(victim);
  const carried = await pwRequest.newContext({ baseURL: API_BASE });
  expect((await follow(carried, collected)).status()).toBe(302);
  const there = await sessionOf(carried);
  expect(there.user.email).toBe(victim);
  expect(there.session.scopeWorkspaceId).toBe(workspaceId);
  expect(there.session.scopeDomain).toBe(OTHER_HOST);
  for (const path of [
    `/api/workspaces/${elsewhere.id}`,
    "/api/me/tokens",
    "/api/auth/list-sessions",
  ]) {
    expect((await carried.get(path)).status(), path).toBe(403);
  }

  // 3. Asked for on the platform's own host: the link, and the session, that
  // it always was.
  const onPlatform = await pwRequest.newContext({ baseURL: API_BASE });
  const member = `eli-${stamp}@example.test`;
  expect((await ask(onPlatform, portal.id, member)).status()).toBe(202);
  const ordinary = await tokenFor(member);
  expect(ordinary).not.toContain(".");
  expect((await follow(onPlatform, ordinary)).status()).toBe(302);
  expect((await sessionOf(onPlatform)).session.scopeWorkspaceId ?? null).toBeNull();
  // …but followed on the domain, it is confined by where it was followed (B130).
  const stray = `fay-${stamp}@example.test`;
  expect((await ask(onPlatform, portal.id, stray)).status()).toBe(202);
  const followedOnDomain = await pwRequest.newContext({ baseURL: `http://${OTHER_HOST}:3001` });
  expect((await follow(followedOnDomain, await tokenFor(stray))).status()).toBe(302);
  expect((await sessionOf(followedOnDomain)).session.scopeWorkspaceId).toBe(workspaceId);

  // 4. Asked for on the domain, for an app the domain is not a name for:
  // the platform's link. The domain names one app, and it is not this one.
  const typed = `gus-${stamp}@example.test`;
  expect((await ask(onDomain, other.id, typed)).status()).toBe(202);
  expect(await tokenFor(typed)).not.toContain(".");

  for (const context of [onDomain, again, carried, onPlatform, followedOnDomain]) {
    await context.dispose();
  }
});

/**
 * B134 — signing in on a custom domain through the platform.
 *
 * The domain remembers the browser that asked and sends it to the platform;
 * the platform, with the person signed in there, makes a code and sends the
 * browser back; the domain spends the code and makes a session. Every claim
 * the design makes about that code is tried here against the running
 * server, and then the whole journey in a browser, three ways.
 */
test("a custom domain is signed in to through the platform, and a stranger is asked first", async ({
  browser,
}) => {
  const PLATFORM_ORIGIN = "http://localhost:5173";
  const { api, email, password, workspaceId } = await freshApp();
  const elsewhere = await createWorkspace(api);
  const claimed = await claim(api, workspaceId, OTHER_HOST);
  expect(claimed.status(), await claimed.text()).toBe(201);
  await verifiedInDb(((await claimed.json()) as { id: string }).id);

  type Session = {
    user: { email: string };
    session: { scopeWorkspaceId: string | null; scopeDomain: string | null };
  } | null;
  const sessionOf = async (context: APIRequestContext) =>
    (await (await context.get("/api/auth/get-session")).json()) as Session;
  const onTheDomain = () => pwRequest.newContext({ baseURL: `http://${OTHER_HOST}:3001` });
  /** Step 1, on the domain: where it sends the browser, and what it told the platform. */
  const begin = async (context: APIRequestContext, to = "/settings") => {
    const response = await context.get(`/api/auth/domain/begin?to=${encodeURIComponent(to)}`, {
      maxRedirects: 0,
    });
    expect(response.status(), await response.text()).toBe(302);
    const sentTo = new URL(response.headers().location ?? "");
    return {
      sentTo,
      ask: {
        domain: sentTo.searchParams.get("domain") ?? "",
        state: sentTo.searchParams.get("state") ?? "",
        to: sentTo.searchParams.get("to") ?? "",
      },
    };
  };
  /** Step 2, on the platform, as its own page asks. */
  const handOver = (
    context: APIRequestContext,
    data: Record<string, unknown>,
    origin: string | null = PLATFORM_ORIGIN,
  ) => context.post("/api/handover", { data, ...(origin ? { headers: { origin } } : {}) });
  /** Step 3, on whichever host: the accept route, as the redirect names it. */
  const accept = (context: APIRequestContext, go: string) => {
    const { pathname, search } = new URL(go);
    return context.get(`${pathname}${search}`, { maxRedirects: 0 });
  };
  const codeFor = async (context: APIRequestContext, ask: Record<string, unknown>) => {
    const response = await handOver(context, ask);
    expect(response.status(), await response.text()).toBe(200);
    return ((await response.json()) as { go: string }).go;
  };

  // 1. A member, already signed in on the platform: no question.
  const onDomain = await onTheDomain();
  const first = await begin(onDomain);
  // To the platform's own page, told the domain and where to land, and
  // given the hash of a secret that stayed behind in a cookie.
  expect(first.sentTo.origin).toBe(PLATFORM_ORIGIN);
  expect(first.sentTo.pathname).toBe("/handover");
  expect(first.ask.domain).toBe(OTHER_HOST);
  expect(first.ask.to).toBe("/settings");
  const secret = (await onDomain.storageState()).cookies.find(
    (cookie) => cookie.name === "simitless.handover",
  );
  expect(secret?.httpOnly).toBe(true);
  expect(secret?.value).toBeTruthy();
  expect(first.ask.state).not.toBe(secret?.value);

  const go = await codeFor(api, first.ask);
  // Back to the domain, at the platform's own scheme and port, with a code
  // that says in its own text what it is for.
  expect(go.startsWith(`${OTHER_ORIGIN}/api/auth/domain/accept?code=`)).toBe(true);
  expect(new URL(go).searchParams.get("code")?.startsWith(`sd1.${workspaceId}.`)).toBe(true);
  const landed = await accept(onDomain, go);
  expect(landed.status(), await landed.text()).toBe(302);
  expect(landed.headers().location).toBe("/settings");
  const here = await sessionOf(onDomain);
  expect(here?.user.email).toBe(email);
  expect(here?.session.scopeWorkspaceId).toBe(workspaceId);
  expect(here?.session.scopeDomain).toBe(OTHER_HOST);
  // A session that works there, and nowhere else.
  expect((await onDomain.get(`/api/workspaces/${workspaceId}/applications`)).status()).toBe(200);
  expect((await onDomain.get(`/api/workspaces/${elsewhere.id}`)).status()).toBe(403);
  // Used once.
  const twice = await accept(onDomain, go);
  expect(twice.headers().location).toBe("/?handover=failed");

  // 2. A code is for the browser that began. Somebody else's browser, sent
  // the accept link, is refused — and the code is gone, not waiting.
  const starter = await onTheDomain();
  const second = await begin(starter);
  const stolen = await codeFor(api, second.ask);
  const other = await onTheDomain();
  await begin(other); // a secret of its own, which is not the one
  const refused = await accept(other, stolen);
  expect(refused.headers().location).toBe("/?handover=failed");
  expect(await sessionOf(other)).toBeNull();
  const bare = await onTheDomain();
  expect((await accept(bare, stolen)).headers().location).toBe("/?handover=failed");
  expect(await sessionOf(bare)).toBeNull();
  expect((await accept(starter, stolen)).headers().location).toBe("/?handover=failed");
  expect(await sessionOf(starter)).toBeNull();
  // Nor is what went through the platform's address enough to finish with.
  const third = await begin(starter);
  const withHash = await pwRequest.newContext({
    baseURL: `http://${OTHER_HOST}:3001`,
    extraHTTPHeaders: { cookie: `simitless.handover=${third.ask.state}` },
  });
  expect((await accept(withHash, await codeFor(api, third.ask))).headers().location).toBe(
    "/?handover=failed",
  );
  expect(await sessionOf(withHash)).toBeNull();

  // 3. The code and its secret, both collected by whoever holds the domain,
  // and presented to the platform's own host: the same confined session.
  const collector = await onTheDomain();
  const fourth = await begin(collector);
  const collected = await codeFor(api, fourth.ask);
  const collectedSecret = (await collector.storageState()).cookies.find(
    (cookie) => cookie.name === "simitless.handover",
  )?.value;
  const carried = await pwRequest.newContext({
    baseURL: API_BASE,
    extraHTTPHeaders: { cookie: `simitless.handover=${collectedSecret}` },
  });
  const carriedTo = await accept(carried, collected);
  expect(carriedTo.status()).toBe(302);
  const made = carriedTo
    .headersArray()
    .filter((header) => header.name.toLowerCase() === "set-cookie")
    .map((header) => header.value.split(";")[0])
    .filter((pair) => pair && !pair.startsWith("simitless.handover="))
    .join("; ");
  const asCarried = await pwRequest.newContext({
    baseURL: API_BASE,
    extraHTTPHeaders: { cookie: made },
  });
  const there = await sessionOf(asCarried);
  expect(there?.user.email).toBe(email);
  expect(there?.session.scopeWorkspaceId).toBe(workspaceId);
  expect(there?.session.scopeDomain).toBe(OTHER_HOST);
  for (const path of [
    `/api/workspaces/${elsewhere.id}`,
    "/api/me/tokens",
    "/api/auth/list-sessions",
  ]) {
    expect((await asCarried.get(path)).status(), path).toBe(403);
  }

  // 4. Somebody the workspace has never heard of is asked, and nothing is
  // made until they say yes.
  const stranger = await signUp();
  const fifth = await begin(await onTheDomain());
  const asked = await handOver(stranger.api, fifth.ask);
  expect(asked.status(), await asked.text()).toBe(200);
  expect(await asked.json()).toEqual({ ask: { domain: OTHER_HOST, email: stranger.email } });
  const agreed = await handOver(stranger.api, { ...fifth.ask, agreed: true });
  expect(Object.keys((await agreed.json()) as object)).toEqual(["go"]);
  // A member who says yes unasked is handed over just the same.
  expect((await handOver(api, { ...fifth.ask, agreed: true })).status()).toBe(200);

  // 5. Who may ask, and for what.
  // Only the platform's own page: not the domain's, and not nobody's.
  expect((await handOver(api, first.ask, OTHER_ORIGIN)).status()).toBe(403);
  expect((await handOver(api, first.ask, null)).status()).toBe(403);
  // Not a session that was itself made on a custom domain.
  const fromConfined = await handOver(onDomain, first.ask);
  expect(fromConfined.status()).toBe(403);
  expect(((await fromConfined.json()) as { confined?: boolean }).confined).toBe(true);
  // Not somebody signed out.
  expect(
    (await handOver(await pwRequest.newContext({ baseURL: API_BASE }), first.ask)).status(),
  ).toBe(401);
  // Only for a domain this deployment serves, and has seen proved.
  expect((await handOver(api, { ...first.ask, domain: "nobody.example.test" })).status()).toBe(404);
  const unproved = named("unproved");
  expect((await claim(api, workspaceId, unproved)).status()).toBe(201);
  expect((await handOver(api, { ...first.ask, domain: unproved })).status()).toBe(404);
  // And the landing is a path on the domain, whatever was asked for.
  const away = await begin(await onTheDomain(), "//evil.example/x");
  expect(away.ask.to).toBe("/");
  // On the platform's own host there is nothing to hand over to.
  const atHome = await (await pwRequest.newContext({ baseURL: API_BASE })).get(
    "/api/auth/domain/begin?to=%2Faccount",
    { maxRedirects: 0 },
  );
  expect(atHome.headers().location).toBe("/account");

  // 6. In a browser, as a member already signed in on the platform meets it:
  // one click on the domain's sign-in page, and they are in.
  const state = await api.storageState();
  const memberContext = await browser.newContext({ storageState: state });
  const page = await memberContext.newPage();
  await page.goto(`${OTHER_ORIGIN}/settings`);
  const door = page.getByTestId("handover-door");
  await expect(door).toHaveText("Sign in through localhost:5173");
  await door.click();
  // Through the platform and back, to the page they asked for.
  await expect(page).toHaveURL(`${OTHER_ORIGIN}/settings`);
  await expect(page.getByTestId("handover-door")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  const inBrowser = (await (
    await memberContext.request.get(`${OTHER_ORIGIN}/api/auth/get-session`)
  ).json()) as Session;
  expect(inBrowser?.user.email).toBe(email);
  expect(inBrowser?.session.scopeWorkspaceId).toBe(workspaceId);
  await memberContext.close();

  // 7. Signed in nowhere: the platform says what the sign-in is for, takes
  // it, and carries on without being asked again.
  const visitorContext = await browser.newContext();
  const visitor = await visitorContext.newPage();
  await visitor.goto(`${OTHER_ORIGIN}/`);
  await visitor.getByTestId("handover-door").click();
  await expect(visitor.getByTestId("handover-for")).toHaveText(
    `Sign in to continue to ${OTHER_HOST}`,
  );
  expect(new URL(visitor.url()).origin).toBe(PLATFORM_ORIGIN);
  await visitor.locator('input[type="email"]').fill(email);
  await visitor.locator('input[type="password"]').fill(password);
  await visitor.getByRole("button", { name: /^sign in$/i }).click();
  await expect(visitor).toHaveURL(`${OTHER_ORIGIN}/`);
  await expect(visitor.getByTestId("handover-door")).toHaveCount(0);
  const visitorSession = (await (
    await visitorContext.request.get(`${OTHER_ORIGIN}/api/auth/get-session`)
  ).json()) as Session;
  expect(visitorSession?.user.email).toBe(email);
  expect(visitorSession?.session.scopeWorkspaceId).toBe(workspaceId);
  await visitorContext.close();

  // 8. A stranger, signed in on the platform: asked by name of the domain,
  // and free to say no.
  const strangerContext = await browser.newContext({
    storageState: await stranger.api.storageState(),
  });
  const unknown = await strangerContext.newPage();
  await unknown.goto(`${OTHER_ORIGIN}/`);
  await unknown.getByTestId("handover-door").click();
  const question = unknown.getByTestId("handover-ask");
  await expect(question).toContainText(`Sign in to ${OTHER_HOST}?`);
  await expect(question).toContainText(stranger.email);
  expect(new URL(unknown.url()).origin).toBe(PLATFORM_ORIGIN);
  // Nothing has been handed over while the question stands.
  expect(
    await (await strangerContext.request.get(`${OTHER_ORIGIN}/api/auth/get-session`)).json(),
  ).toBeNull();
  await unknown.getByTestId("handover-agree").click();
  await expect(unknown).toHaveURL(`${OTHER_ORIGIN}/`);
  const strangerSession = (await (
    await strangerContext.request.get(`${OTHER_ORIGIN}/api/auth/get-session`)
  ).json()) as Session;
  expect(strangerSession?.user.email).toBe(stranger.email);
  expect(strangerSession?.session.scopeWorkspaceId).toBe(workspaceId);
  await strangerContext.close();

  // 9. Signed in nowhere, and signing in with the organisation's identity
  // provider: the browser leaves for the provider and comes back to the
  // platform's front page, not to the hand-over. It is picked up from there.
  const ssoContext = await browser.newContext();
  const viaSso = await ssoContext.newPage();
  await viaSso.goto(`${OTHER_ORIGIN}/`);
  // Not offered on the domain itself, where its redirect could not finish…
  await expect(viaSso.getByTestId("handover-door")).toBeVisible();
  await expect(viaSso.getByTestId("sso-button")).toHaveCount(0);
  await viaSso.getByTestId("handover-door").click();
  // …but on the platform, where it can.
  await viaSso.getByTestId("sso-button").click();
  // The directory's user is nobody this workspace knows, so they are asked.
  const ssoQuestion = viaSso.getByTestId("handover-ask");
  await expect(ssoQuestion).toContainText("idp-user@example.test", { timeout: 15_000 });
  await expect(ssoQuestion).toContainText(`Sign in to ${OTHER_HOST}?`);
  await viaSso.getByTestId("handover-agree").click();
  await expect(viaSso).toHaveURL(`${OTHER_ORIGIN}/`);
  const ssoSession = (await (
    await ssoContext.request.get(`${OTHER_ORIGIN}/api/auth/get-session`)
  ).json()) as Session;
  expect(ssoSession?.user.email).toBe("idp-user@example.test");
  expect(ssoSession?.session.scopeWorkspaceId).toBe(workspaceId);
  // Picked up once: the platform's front page is the front page again.
  const backHome = await ssoContext.newPage();
  await backHome.goto(`${PLATFORM_ORIGIN}/`);
  await expect(backHome.getByText(/workspace/i).first()).toBeVisible();
  expect(new URL(backHome.url()).pathname).toBe("/");
  await ssoContext.close();

  // 10. A portal on its own domain offers the same door, and the customer
  // lands on the portal.
  await forget(OTHER_HOST);
  const portal = await createApp(api, workspaceId, "Client Area");
  const enabled = await api.patch(`/api/workspaces/${workspaceId}/applications/${portal.id}`, {
    data: { config: { portalSignup: true } },
  });
  expect(enabled.ok(), await enabled.text()).toBeTruthy();
  const forPortal = await claim(api, workspaceId, OTHER_HOST, portal.id);
  expect(forPortal.status(), await forPortal.text()).toBe(201);
  await verifiedInDb(((await forPortal.json()) as { id: string }).id);
  const customer = await signUp();
  const customerContext = await browser.newContext({
    storageState: await customer.api.storageState(),
  });
  const portalPage = await customerContext.newPage();
  await portalPage.goto(`${OTHER_ORIGIN}/portal`);
  await expect(portalPage.getByTestId("portal-app-name")).toHaveText("Client Area");
  await portalPage.getByTestId("handover-door").click();
  await portalPage.getByTestId("handover-agree").click();
  await expect(portalPage).toHaveURL(`${OTHER_ORIGIN}/portal`);
  // The portal itself, signed in — not its sign-in card.
  await expect(portalPage.getByRole("button", { name: "Log out" })).toBeVisible();
  // Known to that app now, so the next time there is no question.
  const known = await begin(await onTheDomain(), "/portal");
  expect(Object.keys((await (await handOver(customer.api, known.ask)).json()) as object)).toEqual([
    "go",
  ]);
  await customerContext.close();

  for (const context of [onDomain, starter, other, bare, withHash, collector, carried, asCarried]) {
    await context.dispose();
  }
});

/**
 * B135 — no password on a custom domain.
 *
 * Two halves, and each is checked without the other's help: the server is
 * asked directly, as a script or a form put back by mistake would ask it;
 * and the pages are read in a browser for what they offer.
 */
test("nothing on a custom domain asks for a password, and the server takes none there", async ({
  browser,
}) => {
  const PLATFORM_ORIGIN = "http://localhost:5173";
  const { api, email, password, workspaceId } = await freshApp();
  const portal = await createApp(api, workspaceId, "Client Area");
  const enabled = await api.patch(`/api/workspaces/${workspaceId}/applications/${portal.id}`, {
    data: { config: { portalSignup: true } },
  });
  expect(enabled.ok(), await enabled.text()).toBeTruthy();
  const claimed = await claim(api, workspaceId, OTHER_HOST);
  expect(claimed.status(), await claimed.text()).toBe(201);
  await verifiedInDb(((await claimed.json()) as { id: string }).id);

  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const newcomer = `ida-${stamp}@example.test`;
  const onDomain = await pwRequest.newContext({ baseURL: `http://${OTHER_HOST}:3001` });
  const onPlatform = await pwRequest.newContext({ baseURL: API_BASE });
  const portalApi = `/api/portal/${workspaceId}/${portal.id}`;

  // 1. Every request that carries a password, sent to the domain.
  const carrying: [string, Record<string, unknown>][] = [
    ["/api/auth/sign-in/email", { email, password }],
    // The wrong one is told the same thing: the answer is about the host,
    // and says nothing about the password.
    ["/api/auth/sign-in/email", { email, password: "not-the-password-1" }],
    ["/api/auth/sign-up/email", { email: newcomer, password, name: "Ida" }],
    ["/api/auth/reset-password", { token: "whatever", newPassword: "Another-passw0rd-1" }],
    [`${portalApi}/signup`, { email: newcomer, password, name: "Ida" }],
  ];
  const answers: unknown[] = [];
  for (const [path, data] of carrying) {
    const response = await onDomain.post(path, { data });
    expect(response.status(), `${path}: ${await response.text()}`).toBe(403);
    const body = (await response.json()) as {
      error: string;
      passwordElsewhere?: boolean;
      platformUrl?: string;
    };
    expect(body.passwordElsewhere, path).toBe(true);
    expect(body.platformUrl, path).toBe(PLATFORM_ORIGIN);
    // Where it was refused, and where to go instead.
    expect(body.error, path).toContain(OTHER_HOST);
    expect(body.error, path).toContain("localhost:5173");
    answers.push(body);
  }
  expect(answers[1]).toEqual(answers[0]);
  // Nothing came of any of them: nobody is signed in, and nobody was made.
  expect(await (await onDomain.get("/api/auth/get-session")).json()).toBeNull();
  const made = await control((sql) => sql`SELECT id FROM users WHERE email = ${newcomer}`);
  expect(made).toHaveLength(0);

  // 2. What carries no password is served there as before.
  expect(
    (
      await onDomain.post("/api/auth/request-password-reset", {
        data: { email, redirectTo: `${PLATFORM_ORIGIN}/reset-password` },
      })
    ).status(),
  ).not.toBe(403);
  expect(
    (await onDomain.post(`${portalApi}/magic-link`, { data: { email: newcomer } })).status(),
  ).toBe(202);
  // …and that link is how a new customer gets in, on the domain (B133).
  const linkToken = await tokenFor(newcomer);
  expect(linkToken.startsWith(`sd1.${workspaceId}.`), linkToken).toBe(true);

  // 3. The same requests on the platform's own host are what they were.
  expect(
    (await onPlatform.post("/api/auth/sign-in/email", { data: { email, password } })).ok(),
  ).toBe(true);
  // A reset with a token nobody issued is refused there too, for its own
  // reason: the token, not the host.
  const badToken = await (await pwRequest.newContext({ baseURL: API_BASE })).post(
    "/api/auth/reset-password",
    { data: { token: "whatever", newPassword: "Another-passw0rd-1" } },
  );
  expect(await badToken.text()).not.toContain("passwordElsewhere");
  const other = `jo-${stamp}@example.test`;
  const signedUp = await (await pwRequest.newContext({ baseURL: API_BASE })).post(
    `${portalApi}/signup`,
    { data: { email: other, password, name: "Jo" } },
  );
  expect(signedUp.status(), await signedUp.text()).toBeLessThan(300);

  // 4. The sign-in page on the domain: the door, and nothing to type into.
  const visitorContext = await browser.newContext();
  const page = await visitorContext.newPage();
  for (const address of ["/", "/?signup=1", "/settings"]) {
    await page.goto(`${OTHER_ORIGIN}${address}`);
    const card = page.getByTestId("signin-elsewhere");
    await expect(card, address).toBeVisible();
    // Named for the domain, not for the platform.
    await expect(card.getByRole("heading", { level: 1 })).toHaveText(OTHER_HOST);
    await expect(card.getByTestId("handover-door")).toHaveText("Sign in through localhost:5173");
    await expect(card).toContainText("create an account");
    await expect(page.locator("input"), address).toHaveCount(0);
    await expect(page.getByRole("button", { name: /sign in|sign up|forgot|guest/i })).toHaveCount(
      0,
    );
  }

  // A reset link belongs to the platform. Moved here by hand, the page
  // asks for nothing and says where to take it.
  await page.goto(`${OTHER_ORIGIN}/reset-password?token=moved-by-hand`);
  const moved = page.getByTestId("reset-elsewhere");
  await expect(moved).toContainText("localhost:5173");
  await expect(moved.getByRole("link")).toHaveAttribute(
    "href",
    `${PLATFORM_ORIGIN}/reset-password?token=moved-by-hand`,
  );
  await expect(page.locator("input")).toHaveCount(0);

  // 5. A portal's card on the domain. This deployment cannot send mail, so
  // the door is the way in and there is no form at all.
  const portalAddress = `${OTHER_ORIGIN}/portal/${workspaceId}/${portal.id}`;
  await page.goto(portalAddress);
  await expect(page.getByTestId("portal-app-name")).toHaveText("Client Area");
  await expect(page.getByTestId("handover-door")).toBeVisible();
  await expect(page.locator("input")).toHaveCount(0);
  await expect(page.getByTestId("portal-tabs")).toHaveCount(0);

  // On one that can, it is the emailed link: an address, and no password.
  // (The one fact changed here is "this deployment can send mail"; the form
  // then talks to the real server.)
  await page.route("**/api/portal/*/*/meta", async (route) => {
    const real = await route.fetch();
    await route.fulfill({ response: real, json: { ...(await real.json()), magicLink: true } });
  });
  await page.goto(portalAddress);
  await expect(page.getByTestId("portal-app-name")).toHaveText("Client Area");
  await expect(page.locator('input[type="email"]')).toBeVisible();
  await expect(page.locator('input[type="password"]')).toHaveCount(0);
  await expect(page.getByTestId("portal-tabs")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /password/i })).toHaveCount(0);
  // Beside the form, not instead of it.
  await expect(page.getByTestId("handover-door")).toBeVisible();
  const reader = `kit-${stamp}@example.test`;
  await page.locator('input[type="email"]').fill(reader);
  await page.getByRole("button", { name: "Email me a link" }).click();
  await expect(page.getByText("Check your inbox")).toBeVisible();
  expect((await tokenFor(reader)).startsWith(`sd1.${workspaceId}.`)).toBe(true);
  await visitorContext.close();

  // 6. On the platform's own host both pages still ask for one.
  const homeContext = await browser.newContext();
  const home = await homeContext.newPage();
  await home.goto(`${PLATFORM_ORIGIN}/`);
  await expect(home.locator('input[type="password"]')).toBeVisible();
  await expect(home.getByTestId("signin-elsewhere")).toHaveCount(0);
  await expect(home.getByTestId("handover-door")).toHaveCount(0);
  await home.goto(`${PLATFORM_ORIGIN}/portal/${workspaceId}/${portal.id}`);
  await expect(home.getByTestId("portal-tabs")).toBeVisible();
  await expect(home.locator('input[type="password"]')).toBeVisible();
  await expect(home.getByTestId("handover-door")).toHaveCount(0);
  await homeContext.close();

  await onDomain.dispose();
  await onPlatform.dispose();
});

/**
 * B136 — confirming it is you, from a custom domain.
 *
 * An export asks for a fresh proof (B57). A session on a custom domain can
 * give none there: it may not call the route that takes one (B130), and no
 * password is taken on a custom domain at all (B135). Before this, a member
 * on their company's own domain who exported a table got a tab of JSON.
 */
test("an export on a custom domain is confirmed on the platform, and then goes through", async ({
  browser,
}) => {
  const PLATFORM_ORIGIN = "http://localhost:5173";
  const { api, password, workspaceId, appId, tableId } = await freshApp();
  const claimed = await claim(api, workspaceId, OTHER_HOST);
  expect(claimed.status(), await claimed.text()).toBe(201);
  await verifiedInDb(((await claimed.json()) as { id: string }).id);
  const exportUrl = `/api/workspaces/${workspaceId}/applications/${appId}/export?typeId=${tableId}&format=csv`;
  type Status = { required: boolean; fresh: boolean; methods: string[] };
  const statusOf = async (context: APIRequestContext) =>
    (await (await context.get("/api/me/step-up")).json()) as Status;
  /** The three steps, asking for a proof to ride along. */
  const handOverWithProof = async (platform: APIRequestContext) => {
    const onDomain = await pwRequest.newContext({ baseURL: `http://${OTHER_HOST}:3001` });
    const begun = await onDomain.get("/api/auth/domain/begin?to=%2F&proof=1", { maxRedirects: 0 });
    const sentTo = new URL(begun.headers().location ?? "");
    // The domain asks; it is the platform that decides.
    expect(sentTo.searchParams.get("proof")).toBe("1");
    const handed = await platform.post("/api/handover", {
      data: {
        domain: sentTo.searchParams.get("domain"),
        state: sentTo.searchParams.get("state"),
        to: sentTo.searchParams.get("to"),
        proof: true,
      },
      headers: { origin: PLATFORM_ORIGIN },
    });
    return { onDomain, handed };
  };

  // 1. As it stands for a session made on the domain: it can read that a
  // proof is needed, cannot give one there, and the export is refused.
  const onDomain = await signInOnDomain(api);
  const before = await statusOf(onDomain);
  expect(before.required).toBe(true);
  expect(before.fresh).toBe(false);
  const given = await onDomain.post("/api/me/step-up", {
    data: { password },
    headers: { origin: `http://${OTHER_HOST}:5173` },
  });
  expect(given.status()).toBe(403);
  expect((await statusOf(onDomain)).fresh).toBe(false);
  const refused = await onDomain.get(exportUrl);
  expect(refused.status()).toBe(403);
  expect(((await refused.json()) as { stepUp?: { required: boolean } }).stepUp?.required).toBe(
    true,
  );

  // 2. A proof cannot be claimed without being given: the platform's own
  // session has not proved itself, so nothing is handed over.
  const unproved = await handOverWithProof(api);
  expect(unproved.handed.status(), await unproved.handed.text()).toBe(403);
  expect(
    ((await unproved.handed.json()) as { stepUp?: { required: boolean } }).stepUp?.required,
  ).toBe(true);

  // 3. In a browser, from the click to the download. (Before the platform's
  // session below is proved by the API, so that the browser is really asked.)
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`${OTHER_ORIGIN}/`);
  await page.getByTestId("handover-door").click();
  await expect(page).toHaveURL(`${OTHER_ORIGIN}/`);
  await page.goto(`${OTHER_ORIGIN}/w/${workspaceId}/a/${appId}`);
  await page.getByTestId("export-zip").click();
  // The prompt, with nothing to type into: a sentence and the way there.
  const prompt = page.getByTestId("step-up-dialog");
  await expect(prompt).toContainText("localhost:5173");
  await expect(prompt.locator("input")).toHaveCount(0);
  await expect(page.getByTestId("step-up-secret")).toHaveCount(0);
  const appAddress = page.url();
  await page.getByTestId("step-up-elsewhere").click();
  // On the platform: told which site asked, and asked there in the ordinary way.
  await expect(page.getByTestId("handover-proof")).toContainText(OTHER_HOST);
  expect(new URL(page.url()).origin).toBe(PLATFORM_ORIGIN);
  await page.getByTestId("step-up-secret").fill(password);
  await page.getByTestId("step-up-confirm").click();
  // Back where they were, on the domain…
  await expect(page).toHaveURL(appAddress);
  // …and the same click now hands the file over, with no second prompt.
  const download = page.waitForEvent("download");
  await page.getByTestId("export-zip").click();
  expect((await download).suggestedFilename()).toContain(".zip");
  await expect(page.getByTestId("step-up-dialog")).toHaveCount(0);
  await context.close();

  // 4. The same by hand, once the platform's session has proved itself: the
  // session the domain makes starts out fresh, and the export is the data.
  await proveStepUp(api, password);
  const proved = await handOverWithProof(api);
  expect(proved.handed.status(), await proved.handed.text()).toBe(200);
  const { pathname, search } = new URL(((await proved.handed.json()) as { go: string }).go);
  expect((await proved.onDomain.get(`${pathname}${search}`, { maxRedirects: 0 })).status()).toBe(
    302,
  );
  expect((await statusOf(proved.onDomain)).fresh).toBe(true);
  const exported = await proved.onDomain.get(exportUrl);
  expect(exported.ok(), await exported.text()).toBeTruthy();
  // Still a confined session: fresh, and for this workspace only.
  const session = (await (await proved.onDomain.get("/api/auth/get-session")).json()) as {
    session: { scopeWorkspaceId: string | null };
  };
  expect(session.session.scopeWorkspaceId).toBe(workspaceId);

  // 5. A proof is handed over only when it was asked for. An ordinary
  // sign-in from the same, proved, platform session is not fresh.
  const plain = await signInOnDomain(api);
  expect((await statusOf(plain)).fresh).toBe(false);
  expect((await plain.get(exportUrl)).status()).toBe(403);
  // And the first session, which never came back with one, is as it was.
  expect((await statusOf(onDomain)).fresh).toBe(false);

  for (const each of [onDomain, unproved.onDomain, proved.onDomain, plain]) await each.dispose();
});

/**
 * B143 — a hand-over replaces the session that browser had, and no other.
 *
 * Somebody already signed in on the domain is handed over again every time
 * they confirm it is them (B136). The new session's cookie overwrites the
 * old one's, and the old session used to stay: out of that browser's reach,
 * and one more line in the person's list each time.
 */
test("a second hand-over ends the session that browser had on the domain, and no other", async () => {
  const { api, workspaceId } = await freshApp();
  const claimed = await claim(api, workspaceId, OTHER_HOST);
  expect(claimed.status(), await claimed.text()).toBe(201);
  await verifiedInDb(((await claimed.json()) as { id: string }).id);

  const tokenOf = async (context: APIRequestContext) =>
    (
      (await (await context.get("/api/auth/get-session")).json()) as {
        session: { token: string };
      } | null
    )?.session.token ?? null;
  /** Every session the person has, as their account page on the platform lists them. */
  const listed = async () =>
    ((await (await api.get("/api/auth/list-sessions")).json()) as { token: string }[]).map(
      (session) => session.token,
    );

  // Two browsers on the domain, the same person in both.
  const laptop = await signInOnDomain(api);
  const phone = await signInOnDomain(api);
  const first = await tokenOf(laptop);
  const onPhone = await tokenOf(phone);
  const onPlatform = await tokenOf(api);
  expect(first).not.toBeNull();
  expect(await listed()).toEqual(expect.arrayContaining([first, onPhone, onPlatform]));
  // What somebody who kept the laptop's cookie would still be holding.
  const kept = await pwRequest.newContext({
    baseURL: `http://${OTHER_HOST}:3001`,
    extraHTTPHeaders: {
      cookie: (await laptop.storageState()).cookies
        .map((entry) => `${entry.name}=${entry.value}`)
        .join("; "),
    },
  });
  expect(await tokenOf(kept)).toBe(first);

  // 1. A hand-over that is refused ends nothing. A code made for the phone,
  // presented by the laptop: spent, refused, and the laptop is as it was.
  const begun = await phone.get("/api/auth/domain/begin?to=%2F", { maxRedirects: 0 });
  const ask = new URL(begun.headers().location ?? "").searchParams;
  const handed = await api.post("/api/handover", {
    data: { domain: ask.get("domain"), state: ask.get("state"), to: ask.get("to") },
    headers: { origin: "http://localhost:5173" },
  });
  expect(handed.status(), await handed.text()).toBe(200);
  const { pathname, search } = new URL(((await handed.json()) as { go: string }).go);
  const refused = await laptop.get(`${pathname}${search}`, { maxRedirects: 0 });
  expect(refused.headers().location).toBe("/?handover=failed");
  expect(await tokenOf(laptop)).toBe(first);

  // 2. The laptop is handed over again. It has a new session…
  await signInOnDomain(api, laptop);
  const second = await tokenOf(laptop);
  expect(second).not.toBeNull();
  expect(second).not.toBe(first);
  // …the one it had is gone, from the list and for whoever kept its cookie…
  const now = await listed();
  expect(now).toContain(second);
  expect(now).not.toContain(first);
  expect(await tokenOf(kept)).toBeNull();
  // …and nobody else's is: the other browser on the domain, and the platform.
  expect(now).toEqual(expect.arrayContaining([onPhone, onPlatform]));
  expect(await tokenOf(phone)).toBe(onPhone);
  expect(await tokenOf(api)).toBe(onPlatform);

  for (const each of [laptop, phone, kept]) await each.dispose();
});

/**
 * B144 — a hand-over is not a sign-in from a new device.
 *
 * The cookie a browser is recognised by belongs to the hostname that set
 * it, so the browser a person has used on the platform for a year arrived
 * on each custom domain as one never seen before: one more line under
 * "Devices" on their account, and an email telling them that a new device
 * had signed in, seconds after they chose to go there.
 */
test("being handed over to a custom domain is not a sign-in from a new device", async () => {
  const { api, email, password, workspaceId } = await freshApp();
  const claimed = await claim(api, workspaceId, OTHER_HOST);
  expect(claimed.status(), await claimed.text()).toBe(201);
  await verifiedInDb(((await claimed.json()) as { id: string }).id);
  const devices = async () =>
    ((await (await api.get("/api/me/devices")).json()) as { id: string }[]).length;

  // The browser the account was made in, and nothing else.
  expect(await devices()).toBe(1);

  // Handed over, twice, to two browsers on the domain: still that one device.
  const laptop = await signInOnDomain(api);
  expect(await devices(), "a hand-over was recorded as a new device").toBe(1);
  const again = await signInOnDomain(api);
  expect(await devices()).toBe(1);
  // And it is written down all the same, as what it is (B142).
  const activity = (await (await api.get("/api/me/activity")).json()) as { kind: string }[];
  expect(activity.filter((entry) => entry.kind === "auth.handover")).toHaveLength(2);

  // A sign-in is still a sign-in: the same account, by its password, from a
  // browser the platform has never seen.
  const stranger = await pwRequest.newContext({
    baseURL: API_BASE,
    extraHTTPHeaders: { Origin: "http://localhost:5173" },
  });
  const signedIn = await stranger.post("/api/auth/sign-in/email", { data: { email, password } });
  expect(signedIn.ok(), await signedIn.text()).toBeTruthy();
  expect(await devices()).toBe(2);

  for (const each of [laptop, again, stranger]) await each.dispose();
});

/**
 * The app is deleted from a page on its own domain. The domain goes with
 * it (B111), so the address the maker is standing on stops being this
 * site's as they press the button: wherever the page sends them next has to
 * be somewhere that still exists.
 */
test("deleting an app from its own domain leaves the maker on the platform, not a dead address", async ({
  browser,
}) => {
  const { api, workspaceId, appId } = await freshApp();
  const claimed = await claim(api, workspaceId, OTHER_HOST, appId);
  expect(claimed.status(), await claimed.text()).toBe(201);
  await verifiedInDb(((await claimed.json()) as { id: string }).id);

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  page.on("dialog", (dialog) => void dialog.accept());
  await page.goto(`${OTHER_ORIGIN}/`);
  await page.getByTestId("handover-door").click();
  await expect(page).toHaveURL(new RegExp(`^${OTHER_ORIGIN}/`));
  await page
    .getByRole("navigation", { name: /data types/i })
    .getByRole("button", { name: /Settings/ })
    .click();
  await expect(page.getByTestId("custom-domain")).toContainText(OTHER_HOST);
  await page.getByRole("button", { name: "Delete this app" }).click();

  // On the platform, in the workspace the app was in, signed in as before.
  // (The platform writes the workspace into the address by its short name.)
  await expect(page).toHaveURL(/^http:\/\/localhost:5173\/w\/[^/]+$/);
  await expect(page.getByRole("heading", { name: /apps/i })).toBeVisible();
  // And the app and its domain are gone.
  expect((await api.get(`/api/workspaces/${workspaceId}/applications/${appId}`)).status()).toBe(
    404,
  );
  await context.close();
});

/**
 * B138 — the door through the platform does not lead back to itself.
 *
 * A portal by invitation, on its own domain. Somebody who was not invited
 * signs in through the platform and is handed over. The portal's page used
 * to answer with its sign-in card, whose way in is that same door: round
 * again, for as long as they cared to try.
 */
test("somebody handed over to a portal that has not let them in is told so, once", async ({
  browser,
}) => {
  // Room for the server's list of origins to turn over once (`originIsKnown`).
  test.setTimeout(180_000);
  const { api, workspaceId, appId, tableId } = await freshApp();
  const named = await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { name: "Client Area", config: { portalSignup: false } },
  });
  expect(named.ok(), await named.text()).toBeTruthy();
  // A table is offered through it, so there is a portal here; nobody may
  // let themselves in.
  const exposed = await api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}`,
    { data: { config: { portal: true } } },
  );
  expect(exposed.ok(), await exposed.text()).toBeTruthy();
  const claimed = await claim(api, workspaceId, OTHER_HOST, appId);
  expect(claimed.status(), await claimed.text()).toBe(201);
  await verifiedInDb(((await claimed.json()) as { id: string }).id);

  const uninvited = await signUp();
  const context = await browser.newContext({ storageState: await uninvited.api.storageState() });
  const page = await context.newPage();
  await page.goto(`${OTHER_ORIGIN}/portal`);
  await page.getByTestId("handover-door").click();
  await page.getByTestId("handover-agree").click();
  await expect(page).toHaveURL(`${OTHER_ORIGIN}/portal`);

  // Signed in on the domain, and told where they stand.
  const told = page.getByTestId("portal-no-access");
  await expect(told).toContainText(uninvited.email);
  await expect(told).toContainText("Client Area");
  // Not the card, and so not the door again.
  await expect(page.getByTestId("portal-app-name")).toHaveCount(0);
  await expect(page.getByTestId("handover-door")).toHaveCount(0);
  const session = (await (
    await context.request.get(`${OTHER_ORIGIN}/api/auth/get-session`)
  ).json()) as { user: { email: string } } | null;
  expect(session?.user.email).toBe(uninvited.email);
  // The way on is out. Then the card is the right thing to show, and the
  // door with it. (On a port, as this suite runs, that needed B140: the
  // sign-out was turned away for coming from an origin nobody recognised.)
  await originIsKnown(OTHER_ORIGIN);
  await told.getByRole("button", { name: "Sign out and use another account" }).click();
  await expect(page.getByTestId("portal-app-name")).toHaveText("Client Area");
  await expect(page.getByTestId("handover-door")).toBeVisible();
  expect(
    await (await context.request.get(`${OTHER_ORIGIN}/api/auth/get-session`)).json(),
  ).toBeNull();
  await context.close();
});

/**
 * Whether the server treats a page's origin as one of its own, asked the way
 * a browser's request asks: the answer names the origin back, or does not.
 * Sent to the page's own host, as the page's requests are (B158): a tenant's
 * origin is trusted there and nowhere else.
 */
const allowsOrigin = async (origin: string) => {
  const probe = await pwRequest.newContext({ baseURL: API_BASE });
  const response = await probe.get("/api/health", {
    headers: { origin, host: new URL(origin).host },
  });
  await probe.dispose();
  return response.headers()["access-control-allow-origin"] === origin;
};

/**
 * Wait until a verified domain's origin is on the server's list.
 *
 * The list is kept for a minute (`domainOrigins.ts`), and these tests prove a
 * domain by writing to the database, which the server is not told about. It
 * is nearly always there already, the same hostname having been verified by
 * the test before; "nearly" is how a test comes to fail one run in fifty.
 */
async function originIsKnown(origin: string): Promise<void> {
  await expect.poll(() => allowsOrigin(origin), { timeout: 75_000 }).toBe(true);
}

/**
 * B140 — a custom domain is an origin at the port the deployment is on.
 *
 * A browser's `Origin` carries the port whenever it is not the scheme's
 * default. The origins allowed for a verified domain were built without
 * one, so on any deployment reached on a port — this suite's, a developer's,
 * a self-host on 8443 — a page on a custom domain was a stranger: it could
 * not sign out, and its sockets were refused before they opened.
 */
test("a page on a custom domain is recognised on the port the deployment is on", async ({
  browser,
}) => {
  // Room for the server's list of origins to turn over once (`originIsKnown`).
  test.setTimeout(180_000);
  const { api, email, workspaceId } = await freshApp();
  const claimed = await claim(api, workspaceId, OTHER_HOST);
  expect(claimed.status(), await claimed.text()).toBe(201);
  await verifiedInDb(((await claimed.json()) as { id: string }).id);

  // 1. The origin a browser on that page sends, port and all.
  await originIsKnown(OTHER_ORIGIN);
  // Not another port of the same name, and not a name nobody proved.
  expect(await allowsOrigin(`http://${OTHER_HOST}:9999`)).toBe(false);
  expect(await allowsOrigin("http://nobody.example.test:5173")).toBe(false);
  // The platform's own is what it was.
  expect(await allowsOrigin("http://localhost:5173")).toBe(true);

  // 2. Signing out, as that page asks: the auth library wants an origin it
  // trusts on a request that carries a session.
  const onDomain = await signInOnDomain(api);
  // Each sent to the host its page is on, as a browser would (B158), so the
  // only difference between the two is the port.
  const fromAnotherPort = await onDomain.post("/api/auth/sign-out", {
    data: {},
    headers: { origin: `http://${OTHER_HOST}:9999`, host: `${OTHER_HOST}:9999` },
  });
  expect(fromAnotherPort.ok()).toBe(false);
  expect(await (await onDomain.get("/api/auth/get-session")).json()).not.toBeNull();
  const ended = await onDomain.post("/api/auth/sign-out", {
    data: {},
    headers: { origin: OTHER_ORIGIN, host: new URL(OTHER_ORIGIN).host },
  });
  expect(ended.ok(), `${ended.status()} ${await ended.text()}`).toBeTruthy();
  expect(await (await onDomain.get("/api/auth/get-session")).json()).toBeNull();

  // 3. In a browser: a member on the domain, whose page opens its socket
  // and whose "Sign out" signs them out.
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`${OTHER_ORIGIN}/`);
  await page.getByTestId("handover-door").click();
  await expect(page).toHaveURL(`${OTHER_ORIGIN}/`);
  await expect(page.getByTestId("handover-door")).toHaveCount(0);
  const socket = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        const opened = new WebSocket(`ws://${window.location.host}/ws`);
        const timer = setTimeout(() => resolve("no answer"), 8_000);
        const say = (what: string) => {
          clearTimeout(timer);
          resolve(what);
        };
        opened.onopen = () => {
          opened.close();
          say("open");
        };
        opened.onclose = (event) => say(`closed ${event.code}`);
      }),
  );
  expect(socket, "the live-update socket from a page on the custom domain").toBe("open");

  await page.getByRole("button", { name: "Sign out" }).first().click();
  // Signed out: the domain's sign-in page, and no session behind it.
  await expect(page.getByTestId("signin-elsewhere")).toBeVisible();
  const after = (await (
    await context.request.get(`${OTHER_ORIGIN}/api/auth/get-session`)
  ).json()) as { user: { email: string } } | null;
  expect(after, `still signed in as ${email}`).toBeNull();
  await context.close();
  await onDomain.dispose();
});

/**
 * B142 — an audit entry says which custom domain it was made through.
 *
 * A session made on a custom domain can be collected by whoever holds the
 * hostname, and used inside that tenant's own workspace. What that buys is a
 * trail saying a member did something. So the trail says where each entry
 * came from, and it takes that from the session, not from the request.
 */
test("what is done through a custom domain is written down as done through it", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");
  const claimed = await claim(api, workspaceId, OTHER_HOST);
  expect(claimed.status(), await claimed.text()).toBe(201);
  await verifiedInDb(((await claimed.json()) as { id: string }).id);

  type Action = { kind: string; viaDomain: string | null; detail: Record<string, unknown> };
  const activity = async () =>
    (await (await api.get("/api/me/activity?limit=200")).json()) as Action[];
  const newRecord = async (context: APIRequestContext, name: string) => {
    const made = await context.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [title.id]: name } },
    });
    expect(made.ok(), await made.text()).toBeTruthy();
    return ((await made.json()) as { id: string }).id;
  };
  type Change = { action: string; viaDomain: string | null };
  const historyOf = async (entryId: string) =>
    (await (
      await api.get(`${entryPath(workspaceId, appId)}/${entryId}/history`)
    ).json()) as Change[];

  // 1. On the platform's own host: no domain, as before.
  const atHome = await newRecord(api, "made at home");
  expect((await historyOf(atHome)).map((change) => change.viaDomain)).toEqual([null]);
  const before = await activity();
  expect(before.length).toBeGreaterThan(0);
  expect(before.every((action) => action.viaDomain === null)).toBe(true);

  // 2. Through the domain. Arriving there is itself written down…
  const onDomain = await signInOnDomain(api);
  await expect
    .poll(async () => (await activity()).find((action) => action.kind === "auth.handover"))
    .toMatchObject({ viaDomain: OTHER_HOST, detail: { domain: OTHER_HOST, proved: false } });
  // …and so is what is done there: a record, and the trail of it.
  const there = await newRecord(onDomain, "made through the domain");
  const edited = await api.patch(oneEntryPath(workspaceId, appId, tableId, there), {
    data: { data: { [title.id]: "edited at home" } },
  });
  expect(edited.ok(), await edited.text()).toBeTruthy();
  await expect
    .poll(async () => (await historyOf(there)).map((change) => [change.action, change.viaDomain]))
    .toEqual([
      // Newest first: the edit came from the platform, the record from the domain.
      ["updated", null],
      ["created", OTHER_HOST],
    ]);
  await expect
    .poll(async () =>
      (await activity())
        .filter((action) => action.kind === "entry.created")
        .map((a) => a.viaDomain),
    )
    .toEqual([OTHER_HOST, null]);

  // 3. It is the session that says, not the host the request arrived on. The
  // same confined session, carried to the platform's own host: still through
  // the domain it was made on.
  const cookie = (await onDomain.storageState()).cookies
    .map((entry) => `${entry.name}=${entry.value}`)
    .join("; ");
  const carried = await pwRequest.newContext({
    baseURL: API_BASE,
    extraHTTPHeaders: { cookie },
  });
  const carriedRecord = await newRecord(carried, "made with a carried session");
  await expect
    .poll(async () => (await historyOf(carriedRecord)).map((change) => change.viaDomain))
    .toEqual([OTHER_HOST]);
  // And nothing a request sends can name a domain, or un-name one.
  const claimedByRequest = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [title.id]: "says it came through" }, viaDomain: OTHER_HOST },
    headers: { "x-via-domain": OTHER_HOST, "x-forwarded-host": OTHER_HOST },
  });
  expect(claimedByRequest.ok(), await claimedByRequest.text()).toBeTruthy();
  const pretended = ((await claimedByRequest.json()) as { id: string }).id;
  await expect
    .poll(async () => (await historyOf(pretended)).map((change) => change.viaDomain))
    .toEqual([null]);

  // 4. Where a person reads it: their own activity, on the platform…
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto("/account");
  const list = page.getByTestId("activity-list");
  await expect(list.getByTestId("activity-via").first()).toHaveText(`via ${OTHER_HOST}`);
  // …on some rows and not on all of them.
  const marked = await list.getByTestId("activity-via").count();
  expect(marked).toBeGreaterThan(0);
  expect(marked).toBeLessThan(await list.locator("li").count());
  await context.close();

  await onDomain.dispose();
  await carried.dispose();
});

/**
 * B147 — an invitation to a portal with its own domain names that domain.
 *
 * The address in the email is where the customer signs in, and it is what
 * the maker reads out over the phone where there is no mail server. For a
 * portal on `clients.acme.com` the platform's address would work, and would
 * be the one place in the whole exchange where the customer sees somebody
 * else's name.
 */
test("an invitation names the portal's own domain, and the address invited gets its link there", async () => {
  const { api, workspaceId } = await freshApp();
  const portal = await createApp(api, workspaceId, "Client Area");
  const table = await createTable(api, workspaceId, portal.id);
  // A portal people are invited to: a table shown in it, and no sign-ups.
  const shown = await api.patch(
    `/api/workspaces/${workspaceId}/applications/${portal.id}/types/${table.id}`,
    { data: { config: { portal: true } } },
  );
  expect(shown.ok(), await shown.text()).toBeTruthy();
  const invitations = `/api/workspaces/${workspaceId}/applications/${portal.id}/portal-invitations`;
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const ada = `ada-${stamp}@example.test`;
  const eve = `eve-${stamp}@example.test`;

  // With no domain, the platform's address for it.
  const before = await api.post(invitations, { data: { addresses: ada } });
  expect(before.status(), await before.text()).toBe(201);
  expect(((await before.json()) as { address: string }).address).toMatch(
    new RegExp(`^http://localhost:5173/portal/[^/]+/${portal.slug}$`),
  );

  // A domain claimed and not yet proved is not an address to send anybody.
  const claimed = await claim(api, workspaceId, OTHER_HOST, portal.id);
  expect(claimed.status(), await claimed.text()).toBe(201);
  const pendingDomain = (await (await api.get(invitations)).json()) as { address: string };
  expect(pendingDomain.address).toMatch(/^http:\/\/localhost:5173\/portal\//);

  // Proved: the portal is at the domain, and that is the address given —
  // whichever host the maker happens to be reading the panel on.
  await verifiedInDb(((await claimed.json()) as { id: string }).id);
  const listed = (await (await api.get(invitations)).json()) as { address: string };
  expect(listed.address).toBe(`${OTHER_ORIGIN}/portal`);

  // On that domain the way in is the emailed link (B135), and this portal
  // takes no sign-ups: the link is sent to the address invited and to
  // nobody else, and is good for the domain's workspace.
  const onDomain = await pwRequest.newContext({ baseURL: `http://${OTHER_HOST}:3001` });
  const ask = (email: string) =>
    onDomain.post(`/api/portal/${workspaceId}/${portal.id}/magic-link`, { data: { email } });
  expect((await ask(eve)).status()).toBe(202);
  expect(await tokenFor(eve)).toBe("");
  expect((await ask(ada)).status()).toBe(202);
  const token = await tokenFor(ada);
  expect(token.startsWith(`sd1.${workspaceId}.`), token).toBe(true);
  const landed = await onDomain.get(
    `/api/auth/magic-link/verify?token=${encodeURIComponent(token)}&callbackURL=%2Fportal`,
    { maxRedirects: 0 },
  );
  expect(landed.status(), await landed.text()).toBe(302);
  expect(landed.headers().location).toBe("/portal");
  const access = await onDomain.post(`/api/portal/${workspaceId}/${portal.id}/claim`, {
    headers: { origin: `http://${OTHER_HOST}` },
  });
  expect(access.status(), await access.text()).toBe(201);
  expect((await onDomain.get(`/api/portal/${workspaceId}/${portal.id}/me`)).status()).toBe(200);
  // Spent.
  const after = (await (await api.get(invitations)).json()) as { invitations: unknown[] };
  expect(after.invitations).toEqual([]);

  await onDomain.dispose();
});
