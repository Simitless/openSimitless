import { expect, test } from "./fixtures";
import { createField, createTable, dataOf, entryPath, freshApp } from "./helpers";

/**
 * B172 — a revenue plan: change what is expected, see what it comes to, and
 * set it against what really came in.
 */
const month = (offset: number) => {
  const at = new Date();
  // The first, or the 31st of one month plus one is two months on.
  const moved = new Date(Date.UTC(at.getFullYear(), at.getMonth() + offset, 1));
  return moved.toISOString().slice(0, 7);
};

test("a plan is filled in, saved, and compared with the invoices", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const plan = await createField(api, workspaceId, appId, tableId, "plan", "Plan", {
    currency: "EUR",
  });
  const invoices = await createTable(api, workspaceId, appId, "Invoices");
  const day = await createField(api, workspaceId, appId, invoices.id, "date", "Issued");
  const amount = await createField(api, workspaceId, appId, invoices.id, "money", "Net");
  const base = entryPath(workspaceId, appId);
  const add = async (typeId: string, data: Record<string, unknown>) => {
    const made = await api.post(base, { data: { typeId, data } });
    expect(made.status(), await made.text()).toBe(201);
    return ((await made.json()) as { id: string }).id;
  };
  await add(invoices.id, { [day.id]: `${month(-2)}-10`, [amount.id]: 700 });
  await add(invoices.id, { [day.id]: `${month(-2)}-20`, [amount.id]: 200 });
  await add(invoices.id, { [day.id]: `${month(-1)}-05`, [amount.id]: 1500 });
  await add(invoices.id, { [day.id]: `${month(0)}-01`, [amount.id]: 50 });
  const scenario = await add(tableId, { [name.id]: "Cautious" });

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}/t/${tableId}/e/${scenario}`);
  await page.getByRole("button", { name: "Edit", exact: true }).first().click();
  await page.getByRole("button", { name: "Start a plan" }).click();
  const form = page.getByTestId("plan-input");
  await form.getByLabel("First month").fill(month(-2));
  await form.getByLabel("Price a month").fill("100");
  await form.getByLabel("Join, every month").fill("20");
  await form.getByLabel("Become customers, every month").fill("50");
  // Ten more customers a month: 1,000, 2,000, and on to 12,000.
  await expect(form).toContainText("€12,000");
  await form.getByLabel("Compare with").selectOption({ label: "Invoices" });
  // 900 and 1,500 against 1,000 and 2,000; this month is not over.
  await expect(form).toContainText("€600behind the plan, over 2 months");
  await expect(form.getByRole("row").filter({ hasText: "so far" })).toContainText("€50");
  await page.screenshot({ path: "test-results/plan.png", fullPage: true });

  await expect
    .poll(async () => {
      const res = await api.get(`${base}/${scenario}?typeId=${tableId}`);
      const body = (await res.json()) as { entry?: never };
      const record = (body.entry ?? body) as { data: Record<string, unknown> };
      return dataOf(record)[plan.id];
    })
    .toMatchObject({
      start: month(-2),
      price: 100,
      actual: { typeId: invoices.id, dateFieldId: day.id, amountFieldId: amount.id },
    });
  const refused = await api.post(base, {
    data: { typeId: tableId, data: { [plan.id]: { start: "soon" } } },
  });
  expect(refused.status()).toBe(422);
  await context.close();
});
