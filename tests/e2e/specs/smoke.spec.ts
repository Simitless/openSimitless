import { expect, test } from "./fixtures";

/**
 * Core journey: sign up → workspace → app → table → field → record.
 * A fresh user per run keeps it independent of existing data.
 */
test("sign up and create a workspace, app, table, field and record", async ({ page }) => {
  const stamp = Date.now();
  const email = `e2e-${stamp}@example.com`;

  await page.goto("/");
  await page.getByRole("button", { name: /create one|créez-en un/i }).click();
  await page
    .getByPlaceholder(/name|nom/i)
    .first()
    .fill("E2E User");
  await page.getByPlaceholder(/email|e-mail/i).fill(email);
  await page.getByPlaceholder(/password|mot de passe/i).fill("a-strong-password-1");
  await page.getByTestId("terms-checkbox").check();
  await page.getByRole("button", { name: /create account|créer le compte/i }).click();

  // Workspaces page (welcome card on an empty account).
  await expect(page.getByText(/welcome to simitless|bienvenue sur simitless/i)).toBeVisible();
  await page.getByPlaceholder(/new workspace name|nom du nouvel espace/i).fill(`E2E WS ${stamp}`);
  await page.getByRole("button", { name: /^(create|créer)$/i }).click();
  await page.getByRole("link", { name: new RegExp(`E2E WS ${stamp}`) }).click();

  // Create an app and open it.
  await page.getByPlaceholder(/new app name|nom de la nouvelle application/i).fill("Tracker");
  await page
    .getByRole("button", { name: /^(create|créer)$/i })
    .first()
    .click();
  await page.getByRole("link", { name: /tracker/i }).click();

  // Add a data type ("table" was renamed in the #74 terminology sweep). The
  // sidebar form submits on Enter (its button is a bare "+"), and creation
  // auto-selects the new type, showing its data area.
  const typeName = page.getByPlaceholder(/new data type name|nom du nouveau type/i);
  await typeName.fill("Items");
  await typeName.press("Enter");

  // Add a text field through the schema drawer (the 🛠 toolbar button).
  await page.getByTitle(/fields, settings & access rights/i).click();
  await page
    .getByPlaceholder(/^field name$/i)
    .first()
    .fill("Title");
  await page.getByRole("button", { name: /add field/i }).click();
  await expect(page.getByText(/title\s*\(text\)/i)).toBeVisible();
  // Escape closes the drawer so the data area is clickable again.
  await page.keyboard.press("Escape");

  // Create a record through the form "New entry" opens (a row of inputs in
  // the table itself, until B81).
  await page.getByRole("button", { name: "New entry" }).click();
  await page.getByLabel(/^Title/).fill("First e2e record");
  await page.getByRole("button", { name: /^save$/i }).click();
  await expect(page.getByText("First e2e record")).toBeVisible();
});
