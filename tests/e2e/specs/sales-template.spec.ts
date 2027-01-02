import { expect, test } from "./fixtures";
import { freshApp } from "./helpers";

/**
 * B175: the template that is an app and not a set of tables. Made the way a
 * visitor makes it, from the gallery; what is checked is what only a whole
 * installation can show: that records found each other after every id changed,
 * that formulas over other records were worked out, that dates are around
 * today, and that the views it ships open on something.
 */
test("the sales template is an app with something in it", async ({ browser }) => {
  const { api, workspaceId } = await freshApp();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}`);
  await page.getByRole("button", { name: /start from a template/i }).click();
  await page.getByPlaceholder("Search templates…").fill("Sales and tenders");
  await expect(page.getByLabel(/include example records/i)).toBeChecked();
  await page.getByRole("button", { name: /Sales and tenders/ }).click();

  // Home is the dashboard. Eleven deals, of which six are neither won nor lost.
  const card = (title: string) =>
    page.locator("div.rounded-lg", {
      has: page.getByRole("heading", { name: title, exact: true }),
    });
  await expect(card("Open deals, a year")).toContainText("€246,000");
  await expect(card("Late invoices")).toContainText(/late invoices\s*2$/i);
  await expect(card("Things to do by tonight")).toContainText(/tonight\s*3$/i);

  // Exactly: the app's own name ends in "tenders" and is a link too.
  const table = (name: string) => page.getByText(name, { exact: true }).first();
  await table("Companies").click();
  const client = page.getByRole("row", { name: /Maison Alderney/ });
  await expect(client).toContainText("€98,000.00");
  await expect(client).toContainText("€9,800.40");
  await expect(page.getByRole("row")).toHaveCount(11);

  // B178: a company's page, with its blocks still pointing at the right tables
  // and fields after every id changed.
  await client.getByText("Maison Alderney").first().click();
  const record = page.getByTestId("record-page");
  const rows = (title: string) =>
    record
      .locator("section[data-block]")
      .filter({ has: page.getByRole("button", { name: title }) })
      .getByTestId("related-row");
  await expect(rows("Deals")).toHaveCount(2);
  await expect(rows("Invoices")).toHaveCount(3);
  await expect(rows("Sites")).toHaveCount(3);
  await expect(rows("To do")).toHaveCount(1);
  await expect(rows("Done")).toHaveCount(5);
  await page.keyboard.press("Escape");

  await table("Deals").click();
  await expect(
    page
      .getByRole("button", { name: /Campus consumables/ })
      .or(page.getByText("Campus consumables")),
  ).toBeVisible();
  await expect(page.getByText("€32,000.00")).toBeVisible();

  await table("Activities").click();
  await expect(page.getByText("Chase the proposal")).toBeVisible();
  await expect(page.getByText("First call")).toHaveCount(0);

  await table("Supplier accounts").click();
  await expect(page.getByTestId("matrix-counts")).toContainText("Open 13");

  await table("Tenders").click();
  await expect(page.getByRole("row", { name: /three Corvane hotels/ })).toContainText("€6,900.00");
  await context.close();
});

test("a template's examples can be left out", async ({ browser }) => {
  const { api, workspaceId } = await freshApp();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}`);
  await page.getByRole("button", { name: /start from a template/i }).click();
  await page.getByLabel(/include example records/i).uncheck();
  await page.getByRole("button", { name: /Sales and tenders/ }).click();
  await page.getByText("Companies", { exact: true }).first().click();
  await expect(page.getByText("No entries yet.")).toBeVisible();
  await context.close();
});
