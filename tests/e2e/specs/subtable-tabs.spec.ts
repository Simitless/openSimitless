import { expect, test } from "./fixtures";
import { createField, entryPath, freshApp } from "./helpers";

/**
 * B15 sub-table-as-tab (legacy `tab`, and a `?sub=` deep link): a sub-table
 * flagged `tab` in its config leaves the record view's stacked flow and
 * joins a shared tab bar; only the active tab's table renders, and the
 * choice deep-links via `?sub=` on the full-page record. (`?tab=` until B106,
 * which gave that word to the record's own tabs.)
 */
test("flagged sub-tables render as tabs; unflagged ones stay stacked", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");

  // Three sub-tables: two tabbed, one stacked.
  const makeSub = async (name: string, tab: boolean) => {
    const created = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/types`, {
      data: { parentId: tableId, kind: "object", name },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
    const id = ((await created.json()) as { id: string }).id;
    if (tab) {
      const patched = await api.patch(
        `/api/workspaces/${workspaceId}/applications/${appId}/types/${id}`,
        { data: { config: { tab: true } } },
      );
      expect(patched.ok(), await patched.text()).toBeTruthy();
    }
    await createField(api, workspaceId, appId, id, "text", `${name} note`);
    return id;
  };
  const contactsId = await makeSub("Contacts", true);
  await makeSub("Invoices", true);
  await makeSub("Notes", false);

  const parent = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [title.id]: "Acme" } },
  });
  expect(parent.ok(), await parent.text()).toBeTruthy();
  const entryId = ((await parent.json()) as { id: string }).id;

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}/t/${tableId}/e/${entryId}`);
  // The onboarding tour only appears on the app page, not a deep entry
  // route — dismiss it when present rather than requiring it (CI caught
  // an unconditional click timing out here).
  await page
    .getByRole("button", { name: /got it/i })
    .click({ timeout: 3000 })
    .catch(() => {});

  // Stacked section header for Notes; a tablist holding Contacts + Invoices.
  await expect(page.getByRole("heading", { name: "Notes" })).toBeVisible();
  const tabs = page.getByRole("tablist");
  await expect(tabs.getByRole("tab", { name: "Contacts" })).toBeVisible();
  await expect(tabs.getByRole("tab", { name: "Invoices" })).toBeVisible();
  // Tabbed sub-tables must NOT also render as stacked section headings.
  await expect(page.getByRole("heading", { name: "Contacts" })).toHaveCount(0);

  // First tab active by default; switching updates the deep link.
  await expect(tabs.getByRole("tab", { name: "Contacts" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.getByRole("tab", { name: "Invoices" }).click();
  await expect(page).toHaveURL(/[?&]sub=/);
  await expect(tabs.getByRole("tab", { name: "Invoices" })).toHaveAttribute(
    "aria-selected",
    "true",
  );

  // The ?sub= deep link restores the chosen tab on a fresh load.
  await page.goto(`/w/${workspaceId}/a/${appId}/t/${tableId}/e/${entryId}?sub=${contactsId}`);
  await expect(page.getByRole("tablist").getByRole("tab", { name: "Contacts" })).toHaveAttribute(
    "aria-selected",
    "true",
  );

  await context.close();
});
