import { type Browser, expect, test } from "./fixtures";
import { createField, entryPath, freshApp } from "./helpers";

/**
 * M62 P2's maker-facing half: the quiet indicator and the "show me these"
 * filter.
 *
 * The roadmap is specific about the shape — "a quiet indicator, not a modal",
 * issues listed "per field and per rule", and fixes applied "with tools that
 * already exist". Those are claims about what a maker sees, so they are
 * asserted in a browser rather than against the endpoint (which
 * `data-quality.spec.ts` already covers).
 */
async function openTable(browser: Browser, api: Parameters<typeof createField>[0], url: string) {
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(url);
  return { context, page };
}

test("the indicator appears only once there is something to say, and filters to it", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");
  const stage = await createField(api, workspaceId, appId, tableId, "dropdownselect", "Stage", {
    options: ["draft", "live"],
  });

  for (const [name, stageValue] of [
    ["Alpha", "draft"],
    ["Beta", "live"],
    ["Gamma", "live"],
  ] as const) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [title.id]: name, [stage.id]: stageValue } },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
  }

  const { context, page } = await openTable(browser, api, `/w/${workspaceId}/a/${appId}`);
  // The app opens on its home; the tour panel covers the sidebar until dismissed.
  await page.getByRole("button", { name: /got it/i }).click();
  await page.getByRole("button", { name: /^🗂/ }).first().click();
  await expect(page.getByText("Alpha")).toBeVisible();

  // Nothing is wrong yet, so the chip must not be there — a quiet indicator
  // says nothing when there is nothing to say.
  await expect(page.getByTitle(/no longer accepts/i)).toHaveCount(0);

  // The maker tidies the dropdown; "Alpha" is now holding a removed option.
  const edited = await api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${stage.id}`,
    { data: { config: { options: ["live"] } } },
  );
  expect(edited.ok(), await edited.text()).toBeTruthy();

  await page.reload();
  await page.getByRole("button", { name: /^🗂/ }).first().click();
  const chip = page.getByTitle(/no longer accepts/i);
  await expect(chip, "the indicator appears once a value is stranded").toBeVisible();
  await expect(chip).toContainText("1");

  // Per field and per rule: one line, with its count — not one line per record.
  await chip.click();
  const rule = page.getByRole("button", { name: /configured options/i });
  await expect(rule).toBeVisible();
  await expect(rule).toContainText("1×");

  // "Show me these" narrows the table to the offending records.
  await rule.click();
  await expect(page.getByText("Alpha")).toBeVisible();
  await expect(page.getByText("Beta"), "the healthy rows are filtered out").toHaveCount(0);

  // And the narrowing is undoable from the chip it left behind.
  await page.getByTitle(/stop showing only/i).click();
  await expect(page.getByText("Beta")).toBeVisible();

  await context.close();
});

/**
 * The other half of "migrate where possible, mark where not": the maker is
 * told what an edit would strand *before* they commit to it. Asserted in a
 * browser because the whole point is that a person sees it while deciding.
 */
test("the field editor warns before an edit strands records", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const stage = await createField(api, workspaceId, appId, tableId, "dropdownselect", "Stage", {
    options: ["draft", "live"],
  });
  for (const value of ["draft", "live"]) {
    await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [stage.id]: value } },
    });
  }

  const { context, page } = await openTable(browser, api, `/w/${workspaceId}/a/${appId}`);
  await page.getByRole("button", { name: /got it/i }).click();
  await page.getByRole("button", { name: /^🗂/ }).first().click();
  await page.getByRole("button", { name: /schema/i }).click();
  // The field chip in the schema drawer, not the column header of the same name.
  await page
    .getByTitle(/Edit this field/)
    .filter({ hasText: "Stage" })
    .click();

  const editor = page.getByTestId("field-editor");
  const warning = page.getByTestId("config-impact");
  // Opening a field and changing nothing must not accuse it of anything.
  await expect(warning).toHaveCount(0);

  // Remove "draft" from the options, which strands one record.
  const options = editor.getByRole("textbox").filter({ hasText: /draft/ });
  const optionsBox =
    (await options.count()) > 0 ? options.first() : editor.locator("textarea").first();
  await optionsBox.fill("live");

  await expect(warning, "the maker is warned before saving").toBeVisible();
  await expect(warning).toContainText("1 record");
  await expect(warning, "and told nothing is deleted").toContainText("Nothing is deleted");

  await context.close();
});
