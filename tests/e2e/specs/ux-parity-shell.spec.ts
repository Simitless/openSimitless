import { expect, test } from "@playwright/test";
import { createTable, freshApp } from "./helpers";

/**
 * M43 follow-ups 2–4 — the screen's state lives in the address bar.
 *
 * Legacy drove its edit panels from the URL, and that was not decoration: a
 * panel held in component state cannot be linked to, does not survive a reload,
 * and swallows the Back button — or rather does not, since Back then leaves the
 * app entirely with the panel still open. These pin the three consequences that
 * matter, plus the breadcrumb that could only name the current table once the
 * selection was in the URL too.
 */

test("an edit panel is a link, survives a reload, and closes on Back", async ({ browser }) => {
  const { api, workspaceId, appId } = await freshApp();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();

  // Opened from the address bar alone: this is what makes it shareable.
  await page.goto(`/w/${workspaceId}/a/${appId}?edit=settings`);
  const drawer = page.getByTestId("edit-drawer");
  await expect(drawer).toBeVisible();

  await page.reload();
  await expect(drawer, "a reload lands on the same panel").toBeVisible();

  await page.goBack();
  await expect(drawer, "Back closes the panel rather than leaving the app").toBeHidden();
  expect(new URL(page.url()).searchParams.get("edit")).toBeNull();

  await context.close();
});

test("the app menu on the breadcrumb opens a panel, and the URL says which", async ({
  browser,
}) => {
  const { api, workspaceId, appId } = await freshApp();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}`);

  await page.getByTestId("crumb-app-menu").click();
  await page.getByRole("button", { name: "Email", exact: true }).click();
  await expect(page.getByTestId("edit-drawer")).toBeVisible();
  await expect.poll(() => new URL(page.url()).searchParams.get("edit")).toBe("email");

  await context.close();
});

test("the breadcrumb names the table you are looking at", async ({ browser }) => {
  // Follow-up 3's other half. The crumb lives in the shell, above every page,
  // so it can only know the selection because the selection is in the URL.
  const { api, workspaceId, appId } = await freshApp();
  const table = await createTable(api, workspaceId, appId, "Invoices");
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();

  await page.goto(`/w/${workspaceId}/a/${appId}?table=${table.id}`);
  await expect(page.getByTestId("breadcrumbs").getByText("Invoices")).toBeVisible();

  await context.close();
});

test("workspace settings open over the workspace page, and still have their own address", async ({
  browser,
}) => {
  const { api, workspaceId } = await freshApp();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();

  await page.goto(`/w/${workspaceId}?edit=settings`);
  await expect(page.getByTestId("edit-drawer")).toBeVisible();

  // The full-page route is unchanged: anyone holding a link to it still lands
  // on the same settings, which is why the panel was extracted rather than moved.
  await page.goto(`/w/${workspaceId}/settings`);
  await expect(page.getByTestId("edit-drawer")).toBeHidden();
  await expect(page.getByRole("heading", { name: /Members/i }).first()).toBeVisible();

  await context.close();
});
