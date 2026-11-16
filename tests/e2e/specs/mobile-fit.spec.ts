import { expect, type Page, test } from "./fixtures";
import { createField, entryPath, freshApp } from "./helpers";

/**
 * B53 — the screens fit on a phone.
 *
 * A page that scrolls sideways is the one layout bug nobody reports and
 * everybody feels: the content sits in a 390px column with dead space beside
 * it, and whatever was at the right-hand end of a row — "New entry", here —
 * is off-screen until you think to swipe. The 2026-08-14 phone walk found
 * three, on the maker's main screen and on every public page.
 *
 * This is the guard, and it is machine-checkable rather than a screenshot to
 * eyeball: `documentElement.scrollWidth > clientWidth` means the DOCUMENT is
 * wider than the window. A wide element *inside its own horizontal scroller*
 * does not count and must not — that is how a data table is meant to behave
 * on a phone, and the records table relies on it.
 */

const PHONE = { width: 390, height: 844 };

/** How far the page scrolls sideways, and what is doing it. */
async function sidewaysScroll(page: Page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const culprits: string[] = [];
    for (const el of Array.from(document.querySelectorAll("*"))) {
      // Only elements that overflow *visibly* — anything with its own
      // scroller is containing its content, which is the whole point.
      if (getComputedStyle(el).overflowX !== "visible") continue;
      if (el.scrollWidth <= el.clientWidth + 2) continue;
      // Innermost only: a parent reports the overflow of its child too, and
      // naming the outermost box would point at the wrong element.
      const deeper = Array.from(el.querySelectorAll("*")).some(
        (kid) =>
          getComputedStyle(kid).overflowX === "visible" && kid.scrollWidth > kid.clientWidth + 2,
      );
      if (deeper) continue;
      culprits.push(
        `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)} (${el.clientWidth}→${el.scrollWidth})`,
      );
    }
    return { overflow: doc.scrollWidth - doc.clientWidth, culprits: culprits.slice(0, 5) };
  });
}

test("the maker's table screen fits a phone, as cards", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  // Four columns and long names, which is what makes this fail: the trail,
  // the header and the toolbar all grew with the content they were given.
  const customer = await createField(api, workspaceId, appId, tableId, "text", "Customer");
  const notes = await createField(api, workspaceId, appId, tableId, "textblock", "Notes");
  const amount = await createField(api, workspaceId, appId, tableId, "number", "Amount");
  const due = await createField(api, workspaceId, appId, tableId, "date", "Due");
  await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: tableId,
      data: {
        [customer.id]: "Acme Ltd",
        [notes.id]: "Renewal due in March.",
        [amount.id]: 1200,
        [due.id]: "2026-03-01",
      },
    },
  });

  const context = await browser.newContext({
    viewport: PHONE,
    isMobile: true,
    hasTouch: true,
    storageState: await api.storageState(),
  });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}`);
  const tour = page.getByRole("button", { name: /got it/i });
  if (await tour.isVisible().catch(() => false)) await tour.click();
  // The front page's own button for the table: at this width the sidebar,
  // where a table is a link, is folded away.
  await page.getByRole("button", { name: /^🗂/ }).first().click();
  await expect(page.getByText("Acme Ltd")).toBeVisible();

  const result = await sidewaysScroll(page);
  expect(result.overflow, `page scrolls sideways: ${JSON.stringify(result.culprits)}`).toBe(0);

  // And the thing that used to be off-screen is reachable without swiping.
  const newEntry = page.getByRole("button", { name: /new entry/i }).first();
  const box = await newEntry.boundingBox();
  expect(box, "the new-entry button should be on screen").not.toBeNull();
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(PHONE.width);

  // At this width the records are cards (B85), not a table scrolling sideways
  // in its own box — which is what this used to assert, as the honest
  // alternative to squashing a table to fit. A card needs neither: every
  // field it shows is on screen. `sidewaysScroll` above already holds the
  // page to the phone's width; this holds the records to being readable.
  await expect(page.locator("table")).toHaveCount(0);
  const card = page.getByTestId("record-card").first();
  await expect(card).toBeVisible();
  const cardBox = await card.boundingBox();
  expect((cardBox?.x ?? 0) + (cardBox?.width ?? 0)).toBeLessThanOrEqual(PHONE.width);

  await context.close();
});

test("the public pages fit a phone", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const customer = await createField(api, workspaceId, appId, tableId, "text", "Customer");
  await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [customer.id]: "Acme Ltd" } },
  });
  const link = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}/create-link`,
  );
  const { secret } = (await link.json()) as { secret: string };
  const opened = await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { open: true },
  });
  expect(opened.ok(), await opened.text()).toBeTruthy();

  const context = await browser.newContext({ viewport: PHONE, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  for (const path of [
    "/welcome",
    "/templates",
    "/marketplace",
    `/create/${workspaceId}/${secret}`,
    `/open/${workspaceId}/${appId}`,
    `/portal/${workspaceId}/${appId}`,
  ]) {
    await page.goto(path, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(500);
    const result = await sidewaysScroll(page);
    expect(result.overflow, `${path} scrolls sideways: ${JSON.stringify(result.culprits)}`).toBe(0);
  }
  await context.close();
});

/**
 * M43 item 7 — the global drawer, and the header it emptied.
 *
 * The item was written conditionally ("if the header row gets crowded") and
 * B53's walk settled it: eight controls wrapped into three rows on a phone,
 * so a hundred pixels of every screen was chrome before the app appeared.
 */
test("on a phone the header keeps one row and the rest lives in a drawer", async ({ browser }) => {
  const { api, workspaceId, appId } = await freshApp();
  const context = await browser.newContext({
    viewport: PHONE,
    isMobile: true,
    hasTouch: true,
    storageState: await api.storageState(),
  });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}`);
  const tour = page.getByRole("button", { name: /got it/i });
  if (await tour.isVisible().catch(() => false)) await tour.click();

  // Closed: the drawer's contents are not on the screen at all…
  await expect(page.getByTestId("nav-drawer")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /sign out/i })).toHaveCount(0);
  // …and the header is one row rather than three. Measured, not eyeballed:
  // a wrapped row is taller than the line it holds.
  const header = page.locator("header").first();
  const height = (await header.boundingBox())?.height ?? 0;
  expect(height, "the phone header should be a single row").toBeLessThan(80);

  // The bell stays out of the drawer on purpose — a badge nobody sees until
  // they open a menu is not a badge.
  await expect(page.getByRole("button", { name: /notification/i })).toBeVisible();

  await page.getByTestId("nav-drawer-button").click();
  const drawer = page.getByTestId("nav-drawer");
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("button", { name: /sign out/i })).toBeVisible();

  // Escape closes it, and does not also reach whatever is behind.
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await expect(page.getByText("Acme")).toHaveCount(0); // nothing else changed

  await context.close();
});

test("on a desktop the header is unchanged and there is no drawer button", async ({ browser }) => {
  const { api, workspaceId, appId } = await freshApp();
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    storageState: await api.storageState(),
  });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}`);
  const tour = page.getByRole("button", { name: /got it/i });
  if (await tour.isVisible().catch(() => false)) await tour.click();
  await expect(page.getByRole("button", { name: /sign out/i })).toBeVisible();
  await expect(page.getByTestId("nav-drawer-button")).toBeHidden();
  await context.close();
});
