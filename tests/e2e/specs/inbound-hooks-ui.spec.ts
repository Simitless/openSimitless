import { type Browser, expect, request as pwRequest, test } from "@playwright/test";
import { API_BASE, createField, dataOf, entryPath, freshApp } from "./helpers";

/**
 * M45 n8n bridge: the inbound webhook route itself has thorough coverage in
 * `inbound-hooks.spec.ts`, entirely through the raw API — nothing exercised
 * the maker-facing side of minting one. Until this, `POST
 * .../inbound-hook` had no UI at all: the only way to turn the feature on
 * was to call the endpoint directly, which is not how a maker wiring up n8n
 * actually works. This drives the real "Inbound webhook" panel.
 */

async function openSchema(browser: Browser, api: Parameters<typeof createField>[0], url: string) {
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(url);
  await page.getByRole("button", { name: /schema/i }).click();
  return { context, page };
}

async function sender() {
  return pwRequest.newContext({ baseURL: API_BASE });
}

test("mapping keys through the panel mints a working webhook", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const email = await createField(api, workspaceId, appId, tableId, "email", "Email");
  const plan = await createField(api, workspaceId, appId, tableId, "text", "Plan");

  const { context, page } = await openSchema(browser, api, `/w/${workspaceId}/a/${appId}`);

  await page.getByPlaceholder("incoming JSON key (customer.email)").fill("email");
  await page.getByRole("combobox").filter({ hasText: "Plan" }).selectOption(email.id);
  await page.getByRole("button", { name: "+ map key" }).click();

  await page.getByPlaceholder("incoming JSON key (customer.email)").fill("plan");
  await page.getByRole("combobox").filter({ hasText: "Plan" }).selectOption(plan.id);
  await page.getByRole("button", { name: "+ map key" }).click();

  // Both mapped keys are listed, and "match on" now offers exactly them.
  await expect(page.getByText("email → Email")).toBeVisible();
  await expect(page.getByText("plan → Plan")).toBeVisible();
  await page.getByTitle(/updates that record instead of creating another/).selectOption(email.id);

  await page.getByRole("button", { name: "Create webhook" }).click();
  const urlCode = page.locator("code").filter({ hasText: "/api/hooks/" });
  await expect(urlCode).toBeVisible();
  const shownUrl = await urlCode.textContent();
  const path = new URL(shownUrl!).pathname;

  // A real external sender — no browser session, no cookies — POSTs to the
  // URL the panel just showed, exactly like an n8n HTTP Request node would.
  const external = await sender();
  const created = await external.post(path, {
    data: { email: "ada@example.com", plan: "pro", extra: "ignored" },
  });
  expect(created.status(), await created.text()).toBe(201);

  // The match field configured through the panel turns a repeat into an
  // update rather than a second record.
  const updated = await external.post(path, { data: { email: "ada@example.com", plan: "vip" } });
  expect(updated.status(), await updated.text()).toBe(200);

  const rows = (await (
    await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`)
  ).json()) as { data: Record<string, unknown> }[];
  expect(rows).toHaveLength(1);
  expect(dataOf(rows[0]!)[email.id]).toBe("ada@example.com");
  expect(dataOf(rows[0]!)[plan.id]).toBe("vip");

  // Revoking through the panel kills the URL immediately.
  await page.getByRole("button", { name: "revoke" }).click();
  await expect(page.getByRole("button", { name: "Create webhook" })).toBeVisible();
  expect((await external.post(path, { data: { email: "b@example.com" } })).status()).toBe(404);

  await context.close();
});
