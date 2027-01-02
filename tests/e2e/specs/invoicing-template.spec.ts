import { expect, test } from "./fixtures";
import { freshApp } from "./helpers";

/**
 * B179: the invoicing template, from a quote to the last payment. The numbers
 * are checked in the order somebody would do the work, since each step is
 * worked out from the one before.
 */
test("a quote becomes an invoice, which is issued, paid and credited", async ({ browser }) => {
  test.setTimeout(90_000);
  const { api, workspaceId } = await freshApp();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await page.goto(`/w/${workspaceId}`);
  await page.getByRole("button", { name: /start from a template/i }).click();
  await page.getByPlaceholder("Search templates…").fill("Invoicing");
  await page
    .getByRole("button", { name: /^.*Invoicing/ })
    .first()
    .click();

  // 3,419 on the website, 2,232 and 648: what was paid and what was credited
  // are taken off, and a draft counts for nothing.
  const card = (title: string) =>
    page.locator("div.rounded-lg", {
      has: page.getByRole("heading", { name: title, exact: true }),
    });
  await expect(card("Left to be paid")).toContainText("€6,299");
  await expect(card("Late")).toContainText("€3,419");
  await expect(card("Drafts to issue")).toContainText(/issue\s*1$/i);
  await page.screenshot({ path: "test-results/invoicing-home.png", fullPage: true });

  const table = (name: string) => page.getByText(name, { exact: true }).first();
  const record = page.getByTestId("record-page");
  const block = (title: string) =>
    record
      .locator("section[data-block]")
      .filter({ has: page.getByRole("button", { name: title, exact: true }) });

  await table("Quotes").click();
  await page.getByRole("button", { name: "QUO-0001" }).click();
  await expect(page.getByTestId("issued")).toContainText("QUO-0001");
  await expect(record).toContainText("€1,166.40");
  await page.screenshot({ path: "test-results/invoicing-quote.png", fullPage: true });

  // A new invoice takes the customer and the lines from the quote: all of
  // them, which is more than is left of it.
  await block("Invoices")
    .getByRole("button", { name: /add one/i })
    .click();
  await expect(page.getByTestId("priced-line")).toHaveCount(3);
  await block("Invoices").getByRole("button", { name: "Save", exact: true }).click();
  await expect(block("Invoices").getByTestId("related-row")).toHaveCount(4);
  await block("Invoices")
    .getByTestId("related-row")
    .filter({ hasText: "€10,305.40" })
    .getByRole("link")
    .click();
  await page.getByTestId("issue").getByRole("button", { name: "Issue" }).click();
  await page.getByRole("button", { name: "Issue it" }).click();
  await expect(page.getByTestId("issue").getByRole("alert")).toContainText("left of its quote");

  // What is left is the training, ten percent off: 972 and its tax.
  await page.getByRole("button", { name: "Edit", exact: true }).first().click();
  await page.getByRole("button", { name: "Remove line 3" }).click();
  await page.getByRole("button", { name: "Remove line 1" }).click();
  await expect(page.getByTestId("lines-total")).toHaveText("€1,166.40");
  await page
    .getByRole("button", { name: /^(Save|Done)/ })
    .first()
    .click();
  await page.getByTestId("issue").getByRole("button", { name: "Issue" }).click();
  await page.getByRole("button", { name: "Issue it" }).click();
  await expect(page.getByTestId("issued")).toContainText("Issued as INV-0006");
  await expect(record).toContainText("To pay");

  await block("Payments")
    .getByRole("button", { name: /add one/i })
    .click();
  await block("Payments")
    .getByLabel(/Amount/)
    .first()
    .fill("1000");
  await block("Payments").getByRole("button", { name: "Save", exact: true }).click();
  await expect(record).toContainText("Partly paid");
  await expect(record).toContainText("€166.40");

  await block("Credit notes")
    .getByRole("button", { name: /add one/i })
    .click();
  await block("Credit notes").getByLabel("Reason").fill("Second day cancelled");
  await block("Credit notes").getByLabel("Quantity, line 1").fill("1");
  await block("Credit notes").getByRole("button", { name: "Save", exact: true }).click();
  await block("Credit notes").getByTestId("related-row").getByRole("link").click();
  await page.getByTestId("issue").getByRole("button", { name: "Issue" }).click();
  await page.getByRole("button", { name: "Issue it" }).click();
  await expect(page.getByTestId("issued")).toContainText("Issued as CRE-0002");
  await page.goBack();
  // 583.20 credited of 1,166.40, and 1,000 was paid.
  await expect(page.getByTestId("issued")).toContainText("INV-0006");
  await expect(record).toContainText("To refund");
  await page.screenshot({ path: "test-results/invoicing-invoice.png", fullPage: true });

  const document = page.getByRole("link", { name: /Invoice$/ }).first();
  const printed = await context.newPage();
  // Fetched and then shown, not opened: a document is served with no scripts
  // allowed, and CI's trace puts one in every page it visits.
  const served = await api.get((await document.getAttribute("href")) ?? "");
  expect(served.ok(), await served.text()).toBe(true);
  await printed.setContent(await served.text());
  const body = printed.locator("body");
  await expect(body).toContainText("Invoice INV-0006");
  await expect(body).toContainText("Atelier Exemple");
  await expect(body).toContainText("4 quai Modèle");
  await expect(body).toContainText("Tax 20% of €972.00");
  await expect(body).not.toContainText("{{");
  await printed.screenshot({ path: "test-results/invoicing-printed.png", fullPage: true });
  await context.close();
});
