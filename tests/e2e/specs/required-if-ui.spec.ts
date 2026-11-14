import { type Browser, expect, test } from "./fixtures";
import { createField, entryPath, freshApp } from "./helpers";

/**
 * `requiredIf` (M53b) has been enforced server-side and unit-tested
 * (`validate.test.ts`) since it shipped, but had no maker-facing UI at
 * all — the only way to set one was to PATCH `config` directly. This
 * drives the new condition-builder in the schema editor, then confirms the
 * rule it built is the one the write path actually enforces.
 */
async function openSchema(browser: Browser, api: Parameters<typeof createField>[0], url: string) {
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(url);
  await page.getByRole("button", { name: /got it/i }).click();
  await page.getByRole("button", { name: /^🗂/ }).first().click();
  await page.getByRole("button", { name: /schema/i }).click();
  return { context, page };
}

test("building a requiredIf condition through the schema editor gates writes accordingly", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const type = await createField(api, workspaceId, appId, tableId, "text", "Type");
  const reason = await createField(api, workspaceId, appId, tableId, "text", "Reason");

  const { context, page } = await openSchema(browser, api, `/w/${workspaceId}/a/${appId}`);

  await page
    .getByTitle(/Edit this field/)
    .filter({ hasText: "Reason" })
    .click();
  const editor = page.getByTestId("field-editor");
  await expect(editor.getByText("required if")).toBeVisible();

  // The requiredIf field/op selects render before the "editable by"/"visible
  // to" role selects further down the same panel, so they're combobox 0/1.
  await editor.getByRole("button", { name: "+ condition" }).click();
  await editor.getByRole("combobox").nth(0).selectOption(type.id);
  await editor.getByRole("combobox").nth(1).selectOption("eq");
  await editor.getByPlaceholder("value").fill("other");

  await editor.getByRole("button", { name: "Save" }).click();
  await expect(editor).toHaveCount(0);

  // The chip on the field list reflects the saved rule.
  await expect(page.getByTitle("required, conditionally")).toBeVisible();

  // Enforcement: Type "other" makes Reason required; anything else doesn't.
  const path = entryPath(workspaceId, appId);
  const withoutReason = await api.post(path, {
    data: { typeId: tableId, data: { [type.id]: "normal" } },
  });
  expect(withoutReason.status(), await withoutReason.text()).toBe(201);

  const missingReason = await api.post(path, {
    data: { typeId: tableId, data: { [type.id]: "other" } },
  });
  expect(missingReason.status()).toBe(422);

  const withReason = await api.post(path, {
    data: { typeId: tableId, data: { [type.id]: "other", [reason.id]: "because" } },
  });
  expect(withReason.status(), await withReason.text()).toBe(201);

  await context.close();
});
