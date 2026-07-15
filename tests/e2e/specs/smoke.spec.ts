import { expect, test } from "@playwright/test";

/**
 * Core journey: sign up → workspace → app → table → field → record.
 * A fresh user per run keeps it independent of existing data.
 */
test("sign up and create a workspace, app, table, field and record", async ({ page }) => {
  const stamp = Date.now();
  const email = `e2e-${stamp}@example.com`;

  await page.goto("/");
  await page.getByRole("button", { name: /create one|créez-en un/i }).click();
  await page.getByPlaceholder(/name|nom/i).first().fill("E2E User");
  await page.getByPlaceholder(/email|e-mail/i).fill(email);
  await page.getByPlaceholder(/password|mot de passe/i).fill("a-strong-password-1");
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

  // Add a table, then a text field.
  await page.getByPlaceholder(/new table name|nom de la nouvelle table/i).fill("Items");
  await page.getByRole("button", { name: /add table|ajouter une table/i }).click();
  await expect(page.getByText(/fields of items/i)).toBeVisible();
  await page.getByPlaceholder(/field name/i).fill("Title");
  await page.getByRole("button", { name: /add field/i }).click();
  await expect(page.getByText("Title", { exact: true })).toBeVisible();

  // Create a record through the table's inline editor row.
  await page.getByRole("button", { name: "New entry" }).click();
  await page.locator('tbody input[type="text"]').first().fill("First e2e record");
  await page.getByRole("button", { name: /^save$/i }).click();
  await expect(page.getByText("First e2e record")).toBeVisible();
});
