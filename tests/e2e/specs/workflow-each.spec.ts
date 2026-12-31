import { expect, test } from "./fixtures";
import { addMember, createField, createTable, dataOf, entryPath, freshApp } from "./helpers";

/**
 * B164 — "for every overdue invoice": a workflow that has no record of its own
 * runs once for each record that matches a filter.
 */
async function invoices() {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const field = (table: string, kind: string, name: string, config = {}) =>
    createField(api, workspaceId, appId, table, kind, name, config).then(({ id }) => id);
  const number = await field(tableId, "text", "Number");
  const due = await field(tableId, "date", "Due");
  const status = await field(tableId, "text", "Status");
  const log = (await createTable(api, workspaceId, appId)).id;
  const note = await field(log, "text", "Note");
  const day = (offset: number) =>
    new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  for (const [name, offset, state] of [
    ["F-1", -40, "open"],
    ["F-2", -10, "open"],
    ["F-3", -10, "paid"],
    ["F-4", 10, "open"],
  ] as const) {
    const made = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [number]: name, [due]: day(offset), [status]: state } },
    });
    expect(made.status(), await made.text()).toBe(201);
  }
  const overdue = {
    match: "all",
    conditions: [
      { fieldId: due, op: "lt", value: "today" },
      { fieldId: status, op: "eq", value: "open" },
    ],
  };
  const actions = [
    { kind: "createEntry", config: { typeId: log, data: { [note]: `remind {{${number}}}` } } },
    { kind: "updateEntry", config: { data: { [status]: "reminded" } } },
  ];
  const valuesOf = async (typeId: string, fieldId: string) =>
    (
      (await (await api.get(`${entryPath(workspaceId, appId)}?typeId=${typeId}`)).json()) as {
        data: Record<string, unknown>;
      }[]
    )
      .map((row) => dataOf(row)[fieldId])
      .sort();
  const base = `/api/workspaces/${workspaceId}/applications/${appId}/workflows`;
  return {
    ...{ api, workspaceId, appId, tableId, number, due, status, log, note },
    ...{ overdue, actions, valuesOf, base },
  };
}

test("the steps run once for each record that matches, about that record", async () => {
  const t = await invoices();
  const saved = await t.api.post(t.base, {
    data: {
      name: "Chase",
      trigger: { kind: "manual", typeId: t.tableId, each: t.overdue },
      actions: t.actions,
    },
  });
  expect(saved.status(), await saved.text()).toBe(201);
  const { id } = (await saved.json()) as { id: string };

  const ran = await t.api.post(`${t.base}/${id}/run`, { data: {} });
  expect(await ran.json()).toEqual({ ran: true, records: 2, truncated: false });
  await expect
    .poll(() => t.valuesOf(t.tableId, t.status), { timeout: 10_000 })
    .toEqual(["open", "paid", "reminded", "reminded"]);
  expect(await t.valuesOf(t.log, t.note)).toEqual(["remind F-1", "remind F-2"]);

  // The steps changed what the filter looks at, so there is nobody left.
  const again = await t.api.post(`${t.base}/${id}/run`, { data: {} });
  expect(await again.json()).toMatchObject({ records: 0 });
});

test("a filter that cannot be read runs for nothing, not for everything", async () => {
  const t = await invoices();
  const saved = await t.api.post(t.base, {
    data: {
      name: "Broken",
      trigger: {
        kind: "manual",
        typeId: t.tableId,
        each: { match: "all", conditions: [{ fieldId: t.due, op: "lt", value: "someday" }] },
      },
      actions: t.actions,
    },
  });
  const { id } = (await saved.json()) as { id: string };
  const ran = await t.api.post(`${t.base}/${id}/run`, { data: {} });
  expect(ran.status()).toBe(400);
  expect(await ran.text()).toContain("is a date");
  expect(await t.valuesOf(t.log, t.note)).toEqual([]);
});

test("a trigger that has its own record, or no table, refuses the filter", async () => {
  const t = await invoices();
  for (const [trigger, says] of [
    [{ kind: "entryCreated", typeId: t.tableId, each: t.overdue }, "already about one record"],
    [{ kind: "schedule", cron: "0 9 * * *", each: t.overdue }, "needs the trigger's typeId"],
  ] as const) {
    const refused = await t.api.post(t.base, {
      data: { name: "No", trigger, actions: t.actions },
    });
    expect(refused.status()).toBe(400);
    expect(await refused.text()).toContain(says);
  }
});

test("somebody who may only see their own records runs it for those", async () => {
  const t = await invoices();
  const saved = await t.api.post(t.base, {
    data: {
      name: "Chase",
      trigger: { kind: "manual", typeId: t.tableId, each: t.overdue },
      actions: t.actions,
    },
  });
  const { id } = (await saved.json()) as { id: string };
  const limited = await t.api.patch(
    `/api/workspaces/${t.workspaceId}/applications/${t.appId}/types/${t.tableId}`,
    { data: { config: { rowLevel: { read: true } } } },
  );
  expect(limited.ok(), await limited.text()).toBeTruthy();
  const member = await addMember(t.api, t.workspaceId, "member");
  const ran = await member.api.post(`${t.base}/${id}/run`, { data: {} });
  expect(await ran.json(), await ran.text()).toMatchObject({ records: 0 });
});

test("a schedule goes through the matching records on its own", async () => {
  test.setTimeout(200_000);
  const t = await invoices();
  const saved = await t.api.post(t.base, {
    data: {
      name: "Every minute",
      trigger: { kind: "schedule", cron: "* * * * *", typeId: t.tableId, each: t.overdue },
      actions: t.actions,
    },
  });
  expect(saved.status(), await saved.text()).toBe(201);
  await expect
    .poll(() => t.valuesOf(t.log, t.note), { timeout: 150_000, intervals: [2_000] })
    .toEqual(["remind F-1", "remind F-2"]);
});

test("the editor builds one, and the list says what it was started for", async ({ browser }) => {
  const t = await invoices();
  const context = await browser.newContext({ storageState: await t.api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${t.workspaceId}/a/${t.appId}/workflows`);
  await page.getByRole("button", { name: /new workflow/i }).click();
  await page.getByPlaceholder("Workflow name").fill("Chase the late ones");
  const trigger = page.getByTestId("workflow-trigger-controls");
  await trigger.getByTestId("workflow-trigger-kind").selectOption("manual");
  await expect(page.getByTestId("workflow-each-toggle")).toHaveCount(0);
  await trigger.getByTestId("config-field-typeId").selectOption(t.tableId);
  await page.getByTestId("workflow-each-toggle").check();
  const filter = page.getByTestId("workflow-each-filter");
  await filter.getByRole("button", { name: /^\+ condition$/ }).click();
  await filter.locator("select").nth(1).selectOption(t.due);
  await filter.locator("select").nth(2).selectOption("lt");
  await filter.getByLabel("Which day").selectOption("today");

  await page.getByTitle("Insert a step here").click();
  await page
    .getByTestId("workflow-action-editor")
    .getByTestId("workflow-action-kind")
    .selectOption("stop");
  await page.getByRole("button", { name: /create workflow/i }).click();
  await expect(page.getByText("for each matching record")).toBeVisible();
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.getByTestId("workflow-run-records")).toContainText("3 record(s)");

  // Reopened, it still says what was saved.
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.getByTestId("workflow-each-filter").getByLabel("Which day")).toHaveValue(
    "today",
  );
  await context.close();
});
