import { expect, test } from "./fixtures";
import { createApp, createTable, createWorkspace, signUp } from "./helpers";

/**
 * Addresses a person can read (apps/web/src/addresses.ts).
 *
 * The unit tests cover the translation. What only a browser can show is the
 * part that goes wrong in practice: that a *pasted* address — nothing fetched
 * yet, nothing known — still arrives, that the bar catches up when the app is
 * entered by id, and that an address which names nothing says so instead of
 * rendering a screen around the gap.
 */

async function clinic() {
  const { api } = await signUp();
  // Unique per run: a workspace's slug is unique across the deployment, and
  // the suite's database is shared by every spec in it.
  const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const workspace = await createWorkspace(api, `Clinic ${stamp}`);
  const application = await createApp(api, workspace.id, "Patients");
  const table = await createTable(api, workspace.id, application.id, "Home Visits");
  return {
    api,
    workspaceId: workspace.id,
    appId: application.id,
    tableId: table.id,
    workspaceSlug: `clinic-${stamp}`,
  };
}

test("an address written in ids is shown in names, and a table is part of the path", async ({
  browser,
}) => {
  const { api, workspaceId, appId, workspaceSlug } = await clinic();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();

  // By id — what the server puts in an email, what an old bookmark holds.
  await page.goto(`/w/${workspaceId}/a/${appId}`);
  await expect(page).toHaveURL(new RegExp(`/w/${workspaceSlug}/a/patients$`));

  const tour = page.getByRole("button", { name: /got it/i });
  if (await tour.isVisible().catch(() => false)) await tour.click();
  // A table in the sidebar is a link to the address it opens — the readable
  // one, so that is what "Copy link address" gives.
  const table = page
    .getByRole("navigation", { name: /data types/i })
    .getByRole("link", { name: /Home Visits/ });
  await expect(table).toHaveAttribute("href", `/w/${workspaceSlug}/a/patients/t/home-visits`);

  // …and so it opens in a new tab, which a button never could. The tab
  // starts cold and still arrives.
  const [tab] = await Promise.all([
    context.waitForEvent("page"),
    table.click({ modifiers: ["ControlOrMeta"] }),
  ]);
  await expect(tab).toHaveURL(new RegExp(`/w/${workspaceSlug}/a/patients/t/home-visits$`));
  await expect(tab.getByTestId("breadcrumbs").getByText("Home Visits")).toBeVisible();
  await tab.close();
  await expect(page).toHaveURL(new RegExp(`/w/${workspaceSlug}/a/patients$`));

  await table.click();
  await expect(page).toHaveURL(new RegExp(`/w/${workspaceSlug}/a/patients/t/home-visits$`));
  await expect(table).toHaveAttribute("aria-current", "page");

  // Back is the app, not out of it: a table is a place of its own.
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`/w/${workspaceSlug}/a/patients$`));

  await context.close();
});

test("a pasted address in names opens what it names", async ({ browser }) => {
  const { api, workspaceId, appId, workspaceSlug } = await clinic();
  const created = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/dashboards`,
    { data: { name: "Weekly numbers" } },
  );
  expect(created.ok()).toBeTruthy();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();

  // The API is only ever asked by id. For a frame after the names resolved,
  // the page used to be rendered with them still in its params and asked for
  // `/api/workspaces/clinic-…/…` — a 404 nobody saw.
  const askedByName: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith(`/api/workspaces/${workspaceSlug}`)) askedByName.push(pathname);
  });

  // Cold: this browser has fetched nothing, so every name has to be resolved.
  await page.goto(`/w/${workspaceSlug}/a/patients/t/home-visits`);
  await expect(page.getByTestId("breadcrumbs").getByText("Home Visits")).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/w/${workspaceSlug}/a/patients/t/home-visits$`));
  await page.waitForLoadState("networkidle");
  expect(askedByName).toEqual([]);

  await page.goto(`/w/${workspaceSlug}/a/patients/dashboards/weekly-numbers`);
  await expect(page.getByRole("button", { name: "Weekly numbers" })).toBeVisible();

  await context.close();
});

test("an address that names nothing says so, at every level", async ({ browser }) => {
  const { api, workspaceId, workspaceSlug } = await clinic();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();

  for (const address of [
    "/w/no-such-workspace-anywhere",
    `/w/${workspaceSlug}/a/no-such-app`,
    `/w/${workspaceSlug}/a/patients/t/no-such-table`,
    `/w/${workspaceSlug}/a/patients/dashboards/no-such-dashboard`,
    // A well-formed id that is nobody's. This one used to render the
    // workspace screen regardless — empty, with Create buttons.
    `/w/${workspaceId.slice(0, -1)}${workspaceId.endsWith("0") ? "1" : "0"}`,
    "/no/such/route",
  ]) {
    await page.goto(address);
    await expect(page.getByTestId("not-found"), address).toBeVisible();
    await expect(page.getByRole("button", { name: "Create" }), address).toHaveCount(0);
  }

  await context.close();
});

test("two things with one name get two addresses", async () => {
  const { api, workspaceId } = await clinic();
  // No slug sent: the server derives it, and numbers the second.
  const first = await api.post(`/api/workspaces/${workspaceId}/applications`, {
    data: { name: "Stock" },
  });
  const second = await api.post(`/api/workspaces/${workspaceId}/applications`, {
    data: { name: "Stock" },
  });
  expect(((await first.json()) as { slug: string }).slug).toBe("stock");
  expect(((await second.json()) as { slug: string }).slug).toBe("stock-2");

  // A name with no Latin letters used to be refused outright (empty slug).
  const named = await api.post("/api/workspaces", { data: { name: "顧客管理" } });
  expect(named.status()).toBe(201);
  expect(((await named.json()) as { slug: string }).slug).toMatch(/^workspace(-\d+)?$/);
});

/**
 * B103 — the front page's own controls for a table, the dashboards and the
 * workflows. In the sidebar those became links in B90; here they stayed
 * buttons, and on a phone, where the sidebar is folded away, these are the
 * navigation.
 */
test("what opens a place from the app's front page is a link to it", async ({ browser }) => {
  const { api, workspaceId, appId, workspaceSlug } = await clinic();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  const home = `/w/${workspaceSlug}/a/patients`;
  // The front page itself, not the sidebar beside it.
  const front = page.getByTestId("app-front");

  await page.goto(`/w/${workspaceId}/a/${appId}`);
  const tour = page.getByRole("button", { name: /got it/i });
  if (await tour.isVisible().catch(() => false)) await tour.click();

  const table = front.getByRole("link", { name: /Home Visits/ });
  await expect(table).toHaveAttribute("href", `${home}/t/home-visits`);
  await expect(front.getByRole("link", { name: /Dashboards/ })).toHaveAttribute(
    "href",
    `${home}/dashboards`,
  );
  await expect(front.getByRole("link", { name: /Workflows/ })).toHaveAttribute(
    "href",
    `${home}/workflows`,
  );

  // The sidebar says the same. Its two used to keep the address they were
  // first drawn with, which for an app entered by id still had the id in it.
  await expect(
    page.getByRole("navigation", { name: /data types/i }).getByRole("link", { name: /Dashboards/ }),
  ).toHaveAttribute("href", `${home}/dashboards`);

  // A new tab, which a button could not open, and it arrives.
  const [tab] = await Promise.all([
    context.waitForEvent("page"),
    table.click({ modifiers: ["ControlOrMeta"] }),
  ]);
  await expect(tab).toHaveURL(new RegExp(`${home}/t/home-visits$`));
  await expect(tab.getByTestId("breadcrumbs").getByText("Home Visits")).toBeVisible();
  await tab.close();

  // A plain click goes there without loading the page again: what the page
  // was holding is still held.
  await page.evaluate(() => {
    (window as unknown as { samePage: boolean }).samePage = true;
  });
  await table.click();
  await expect(page).toHaveURL(new RegExp(`${home}/t/home-visits$`));
  expect(await page.evaluate(() => (window as unknown as { samePage?: boolean }).samePage)).toBe(
    true,
  );

  // Every layout a front page can have, not only the default one.
  for (const kind of ["sun", "mobile", "buttons"]) {
    const set = await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
      data: { mainView: { kind, config: {} } },
    });
    expect(set.ok(), await set.text()).toBeTruthy();
    await page.goto(home);
    // The table's own link, not the sun view's "New record in Home Visits"
    // beside it (#523), which goes to the same table with `?new=1`.
    await expect(
      front.getByRole("link", { name: /^(?!New record).*Home Visits/ }),
      kind,
    ).toHaveAttribute("href", `${home}/t/home-visits`);
  }

  await context.close();
});
