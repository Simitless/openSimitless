import { type APIRequestContext, type Browser, expect, test } from "./fixtures";
import { createField, freshApp } from "./helpers";

/**
 * B32 — contextual help reachable without a mouse.
 *
 * The point of replacing native `title` attributes is that a `title` only
 * appears on pointer hover: a touch user, a keyboard user and most screen
 * readers never get it, and nothing on screen says help exists at all. So
 * what this spec checks is exactly the part a `title` could not do —
 * keyboard operation, an on-screen affordance, and Escape returning focus.
 */

/** Sign in as the app's owner and open one field's editor in the schema drawer. */
async function openFieldEditor(
  browser: Browser,
  api: APIRequestContext,
  url: string,
  // The field's own name. The chip also prints the kind's label, which is
  // the platform's wording and not something a spec about help should pin.
  fieldName = "Title",
) {
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(url);
  await page.getByRole("button", { name: /schema/i }).click();
  await page
    .getByTitle(/Edit this field/)
    .filter({ hasText: fieldName })
    .click();
  // Scoped to the field EDITOR: the same settings (and so the same help)
  // also live in the add-field form above it, which is the point — help
  // belongs on both — but a page-wide locator would match two buttons.
  return { context, page, editor: page.getByTestId("field-editor") };
}

test("field-setting help opens from the keyboard and closes on Escape", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  await createField(api, workspaceId, appId, tableId, "text", "Title");
  const { context, page, editor } = await openFieldEditor(
    browser,
    api,
    `/w/${workspaceId}/a/${appId}`,
  );

  // Discoverable: the ❔ is on screen, not hidden behind a hover.
  const help = editor.getByRole("button", { name: "Help about read-only" });
  await expect(help).toBeVisible();
  await expect(help).toHaveAttribute("aria-expanded", "false");

  // Operable from the keyboard — the thing a title attribute cannot do.
  await help.focus();
  await page.keyboard.press("Enter");
  await expect(help).toHaveAttribute("aria-expanded", "true");
  await expect(editor.getByRole("note")).toContainText(/nobody can change values after creation/i);

  // Escape closes it and hands focus back, so a keyboard user is not
  // dropped at the top of the document.
  await page.keyboard.press("Escape");
  await expect(editor.getByRole("note")).toHaveCount(0);
  await expect(help).toBeFocused();
  // …and closes *only* the help. The schema drawer behind it closes on
  // Escape too, so without the popover consuming the key, asking what a
  // setting means would also throw away the field you were configuring.
  await expect(editor).toBeVisible();
  await context.close();
});

test("the help button does not toggle the setting it explains", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  await createField(api, workspaceId, appId, tableId, "text", "Title");
  const { context, editor } = await openFieldEditor(browser, api, `/w/${workspaceId}/a/${appId}`);

  // The ❔ sits beside its <label>, never inside it — inside, every click
  // for help would have flipped the checkbox.
  const indexed = editor.getByTestId("field-indexed");
  await expect(indexed).not.toBeChecked();
  await editor.getByRole("button", { name: "Help about indexing" }).click();
  await expect(editor.getByRole("note")).toBeVisible();
  await expect(indexed).not.toBeChecked();
  await context.close();
});

/**
 * The ❔ lives in the plugin SDK, not in the app, so a plugin's own field
 * settings explain themselves with the same component the app uses. This
 * test is what proves that: an `identicode` field's settings come entirely
 * from `@simitless/field-identifier`, and its help has to work there too —
 * otherwise one half of the field editor teaches and the other half is
 * silent, which is the state B32 set out to fix.
 */
test("a plugin's own field settings carry the same help", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  await createField(api, workspaceId, appId, tableId, "identicode", "Reference");
  const { context, editor } = await openFieldEditor(
    browser,
    api,
    `/w/${workspaceId}/a/${appId}`,
    "Reference",
  );

  const help = editor.getByRole("button", { name: "Help about sequential numbering" });
  await expect(help).toBeVisible();
  await help.click();
  await expect(editor.getByRole("note")).toContainText(/number records 1, 2, 3/i);
  // And it did not flip the setting it explains.
  await expect(editor.getByTestId("identifier-sequence")).not.toBeChecked();
  await context.close();
});
