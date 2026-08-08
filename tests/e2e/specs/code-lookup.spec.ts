import { expect, test } from "@playwright/test";
import { addMember, createField, entryPath, freshApp } from "./helpers";

/**
 * B15 — scan or type a code, open the record. Legacy's direct access.
 *
 * The claims worth pinning are the two that make it usable and the one that
 * makes it safe: an exact match opens exactly one record, a near-miss opens
 * nothing at all (a scan that half-matched and opened the wrong asset is worse
 * than one that found nothing, because the person acts on what opens), and the
 * reader's own access decides what can be found.
 */

const lookupPath = (workspaceId: string, appId: string, typeId: string, code: string) =>
  `/api/workspaces/${workspaceId}/applications/${appId}/types/${typeId}/lookup?code=${encodeURIComponent(code)}`;

/** A table with a barcode column and two records in it. */
async function aStockroom() {
  const app = await freshApp();
  const { api, workspaceId, appId, tableId } = app;
  const sku = await createField(api, workspaceId, appId, tableId, "barcode", "SKU");
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const make = async (code: string, label: string) => {
    const made = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [sku.id]: code, [name.id]: label } },
    });
    expect(made.ok(), await made.text()).toBeTruthy();
    return ((await made.json()) as { id: string }).id;
  };
  return {
    ...app,
    skuField: sku.id,
    nameField: name.id,
    widgetId: await make("5901234123457", "Widget"),
    gadgetId: await make("4006381333931", "Gadget"),
  };
}

test("a code opens its record, and a near-miss opens nothing", async () => {
  const { api, workspaceId, appId, tableId, widgetId } = await aStockroom();

  const found = await api.get(lookupPath(workspaceId, appId, tableId, "5901234123457"));
  expect(found.ok(), await found.text()).toBeTruthy();
  expect(((await found.json()) as { entryId: string | null }).entryId).toBe(widgetId);

  // Exact, never partial: a prefix of a real code is not that record.
  const partial = await api.get(lookupPath(workspaceId, appId, tableId, "590123"));
  expect(((await partial.json()) as { entryId: string | null }).entryId).toBeNull();

  // Nor is a code nobody has.
  const absent = await api.get(lookupPath(workspaceId, appId, tableId, "0000000000000"));
  expect(((await absent.json()) as { entryId: string | null }).entryId).toBeNull();

  // A scanner sends trailing whitespace with the newline; that is the same code.
  const padded = await api.get(lookupPath(workspaceId, appId, tableId, "  5901234123457 "));
  expect(((await padded.json()) as { entryId: string | null }).entryId).toBe(widgetId);
});

test("a unique field is scannable without being declared twice", async () => {
  // The rule that keeps this out of the config: `unique` already promises at
  // most one record per value, which is the promise a lookup rests on.
  const { api, workspaceId, appId, tableId } = await aStockroom();
  const reference = await createField(api, workspaceId, appId, tableId, "text", "Reference");
  const marked = await api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${reference.id}`,
    { data: { config: { unique: true } } },
  );
  expect(marked.ok(), await marked.text()).toBeTruthy();

  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [reference.id]: "INV-2026-0001" } },
  });
  const entryId = ((await created.json()) as { id: string }).id;

  const found = await api.get(lookupPath(workspaceId, appId, tableId, "INV-2026-0001"));
  expect(((await found.json()) as { entryId: string | null }).entryId).toBe(entryId);
});

test("a code finds nothing for somebody who could not read the record anyway", async () => {
  // The index of codes is not a way around the type's ACL: "no match" and "not
  // allowed" look the same from outside, which is the point.
  const { api, workspaceId, appId, tableId } = await aStockroom();
  const member = await addMember(api, workspaceId, "member");
  const locked = await api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}`,
    { data: { config: { acl: { read: "admin" } } } },
  );
  expect(locked.ok(), await locked.text()).toBeTruthy();

  const refused = await member.api.get(lookupPath(workspaceId, appId, tableId, "5901234123457"));
  expect(refused.status()).toBe(403);
});

test("a table with no codes has nothing to look one up in", async () => {
  const app = await freshApp();
  const { api, workspaceId, appId, tableId } = app;
  await createField(api, workspaceId, appId, tableId, "text", "Name");

  const answered = await api.get(lookupPath(workspaceId, appId, tableId, "anything"));
  expect(answered.ok(), await answered.text()).toBeTruthy();
  expect(((await answered.json()) as { entryId: string | null }).entryId).toBeNull();
});

test("typing a code in the toolbar opens the record it names", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await aStockroom();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}?table=${tableId}`);

  const box = page.getByTestId("code-lookup");
  await expect(box, "the table has a barcode column, so the box is offered").toBeVisible();
  await box.fill("4006381333931");
  await box.press("Enter");
  // A keyboard-wedge scanner sends exactly that: the code, then a newline.
  await expect(page.getByText("Gadget").first()).toBeVisible();

  await context.close();
});
