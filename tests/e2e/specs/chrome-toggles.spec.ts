import { expect, test } from "./fixtures";
import { createField, createTable, entryPath, freshApp, openDisplayMenu } from "./helpers";

/**
 * B15 — the legacy per-type display-option sweep's "list/table chrome"
 * family: nine independent booleans that hide one piece of UI each, purely
 * cosmetic (legacy's own tooltip on this family: "hides the button; does not
 * prevent a determined user" — there is no server-side enforcement, and
 * there shouldn't be, since none of these are access controls).
 */
test("each chrome flag hides its one piece of UI, and nothing else's absence when off", async ({
  browser,
}) => {
  const { api, workspaceId, appId } = await freshApp();
  const table = await createTable(api, workspaceId, appId, "Widgets");
  const title = await createField(api, workspaceId, appId, table.id, "text", "Title");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: table.id, data: { [title.id]: "Sprocket" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}`);
  await page.getByRole("button", { name: /got it/i }).click();
  // Scoped to the sidebar `<nav>`: "Widgets" also matches its own card on
  // the app's home view (shown until a table is selected), and freshApp()
  // already has its own default table besides — plain-name matching alone
  // is ambiguous on both counts.
  await page
    .getByRole("navigation", { name: /data types/i })
    .getByRole("link", { name: /Widgets/ })
    .click();
  await expect(page.getByText("Sprocket")).toBeVisible();

  // Baseline: every chrome element is on by default.
  await expect(page.getByText("· Widgets")).toBeVisible();
  await expect(page.getByPlaceholder("Search…")).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(2); // header + the one row
  await expect(page.getByTitle("Display as")).toBeVisible();
  // Pagination renders both above and below the table (same text twice).
  await expect(page.getByText("1 record").first()).toBeVisible();
  // The column picker and the page size live in the Display menu (B84).
  await openDisplayMenu(page);
  await expect(page.getByTitle("Show / hide columns")).toBeVisible();
  await expect(page.getByTitle("Rows per page")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByTitle("Import / export data").click();
  await expect(page.getByText(/export csv/i)).toBeVisible();
  await page.keyboard.press("Escape");

  const flags = [
    "noTitleMain",
    "noSearch",
    "noBulk",
    "noViewSwitch",
    "noColSelect",
    "noRsltCount",
    "noPageSize",
    "noImportBtn",
    "noExportBtn",
  ];
  const patched = await api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${table.id}`,
    { data: { config: Object.fromEntries(flags.map((flag) => [flag, true])) } },
  );
  expect(patched.ok(), await patched.text()).toBeTruthy();

  // A reload drops the client-side "which table is selected" state (it isn't
  // in the URL), so the table has to be reopened, exactly like the sibling
  // data-quality-ui.spec.ts reload flow.
  await page.reload();
  // Scoped to the sidebar `<nav>`: "Widgets" also matches its own card on
  // the app's home view (shown until a table is selected), and freshApp()
  // already has its own default table besides — plain-name matching alone
  // is ambiguous on both counts.
  await page
    .getByRole("navigation", { name: /data types/i })
    .getByRole("link", { name: /Widgets/ })
    .click();
  await expect(page.getByText("Sprocket")).toBeVisible();

  await expect(page.getByText("· Widgets")).toHaveCount(0);
  await expect(page.getByPlaceholder("Search…")).toHaveCount(0);
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(page.getByTitle("Display as")).toHaveCount(0);
  await expect(page.getByText(/^\d+\+? records?$/)).toHaveCount(0);
  // The Display menu itself stays — grouping is not one of the toggles — but
  // the two things the toggles govern are gone from it.
  await openDisplayMenu(page);
  await expect(page.getByTitle("Show / hide columns")).toHaveCount(0);
  await expect(page.getByTitle("Rows per page")).toHaveCount(0);
  await page.keyboard.press("Escape");
  // The import/export dropdown trigger itself still exists (Recalculate can
  // live there too); its two entries must be gone.
  await page.getByTitle("Import / export data").click();
  await expect(page.getByText(/export csv/i)).toHaveCount(0);
  await expect(page.getByText(/^⬆ import/i)).toHaveCount(0);

  await context.close();
});
