import { type Browser, expect, test } from "./fixtures";
import { createField, createTable, freshApp } from "./helpers";

/**
 * M45: the editor renders its pickers and per-step forms from the
 * deployment's own registries (`GET /meta/workflow-actions`,
 * `GET /meta/workflow-triggers`) rather than the four-of-each list it used
 * to hard-code.
 *
 * Before this, `configFields` existed on the wire (M44 P1) but nothing read
 * it — the picker and every field in the step editor were fixed JSX, so an
 * installed third-party action was dispatchable and *savable* but invisible
 * here. Asserted in a browser because the whole point is what a maker sees.
 */
async function openWorkflows(
  browser: Browser,
  api: Parameters<typeof createField>[0],
  url: string,
) {
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(url);
  return { context, page };
}

test("the trigger and action pickers list what this deployment registers, not a fixed four", async ({
  browser,
}) => {
  const { api, workspaceId, appId } = await freshApp();
  const { context, page } = await openWorkflows(
    browser,
    api,
    `/w/${workspaceId}/a/${appId}/workflows`,
  );

  await page.getByRole("button", { name: /new workflow/i }).click();

  const triggerOptions = await page
    .getByTestId("workflow-trigger-kind")
    .locator("option")
    .allTextContents();
  expect(triggerOptions).toEqual([
    "Manual",
    "When a record is created",
    "When a record is updated",
    "On a schedule (cron)",
  ]);

  // A fresh workflow starts with no steps; "+" both inserts and opens one.
  await page.getByTitle("Insert a step here").click();
  const actionOptions = await page
    .getByTestId("workflow-action-kind")
    .locator("option")
    .allTextContents();
  expect(actionOptions).toEqual([
    "Create a record",
    "Update the triggering record",
    "Send an email",
    "Call a webhook",
    "Ask the AI about this record",
    "Generate a series of records",
    "Stop the automation",
  ]);

  await context.close();
});

test("creating a workflow through the editor: fields render generically from configFields", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const stage = await createField(api, workspaceId, appId, tableId, "text", "Stage");
  const log = await createTable(api, workspaceId, appId, "Audit log");
  const note = await createField(api, workspaceId, appId, log.id, "text", "Note");

  const { context, page } = await openWorkflows(
    browser,
    api,
    `/w/${workspaceId}/a/${appId}/workflows`,
  );

  await page.getByRole("button", { name: /new workflow/i }).click();
  await page.getByPlaceholder("Workflow name").fill("Log created records");

  const triggerControls = page.getByTestId("workflow-trigger-controls");
  await triggerControls.getByTestId("workflow-trigger-kind").selectOption("entryCreated");
  await triggerControls.getByTestId("config-field-typeId").selectOption(tableId);

  await page.getByTitle("Insert a step here").click();
  const actionEditor = page.getByTestId("workflow-action-editor");
  await actionEditor.getByTestId("workflow-action-kind").selectOption("createEntry");
  await actionEditor.getByTestId("config-field-typeId").selectOption(log.id);
  await actionEditor
    .getByTestId("config-field-data")
    .fill(JSON.stringify({ [note.id]: `created: {{${stage.id}}}` }));

  await page.getByRole("button", { name: /create workflow/i }).click();
  await expect(page.getByText("Log created records")).toBeVisible();
  await expect(page.getByText(/when a record is created/i)).toBeVisible();

  const stored = (await (
    await api.get(`/api/workspaces/${workspaceId}/applications/${appId}/workflows`)
  ).json()) as { name: string; trigger: Record<string, unknown>; actions: { config: unknown }[] }[];
  const workflow = stored.find((w) => w.name === "Log created records")!;
  expect(workflow.trigger.typeId).toBe(tableId);
  expect(workflow.actions[0]!.config).toEqual({
    typeId: log.id,
    data: { [note.id]: `created: {{${stage.id}}}` },
  });

  await context.close();
});

/**
 * The remount-on-kind-switch fix: a `record`-kind control (the JSON editor
 * for `data`) keeps its own local text state so it can be mid-edit and
 * invalid. `createEntry` and `updateEntry` both declare a `data` field at
 * the same key — switching between them resets `config` to `{}`, and
 * without a kind-qualified key on the control, React would treat it as the
 * *same* field across the switch and keep showing the previous kind's
 * leftover text instead of the fresh, empty one.
 */
test("switching between two kinds that share a field key does not leak its stale text", async ({
  browser,
}) => {
  const { api, workspaceId, appId } = await freshApp();
  const { context, page } = await openWorkflows(
    browser,
    api,
    `/w/${workspaceId}/a/${appId}/workflows`,
  );

  await page.getByRole("button", { name: /new workflow/i }).click();
  await page.getByTitle("Insert a step here").click();

  const actionEditor = page.getByTestId("workflow-action-editor");
  await actionEditor.getByTestId("workflow-action-kind").selectOption("createEntry");
  await expect(actionEditor.getByTestId("config-field-typeId")).toBeVisible();
  await actionEditor.getByTestId("config-field-data").fill('{"leftover":"should not survive"}');

  // updateEntry has no `typeId` field and the same `data` key as createEntry.
  await actionEditor.getByTestId("workflow-action-kind").selectOption("updateEntry");
  await expect(actionEditor.getByTestId("config-field-typeId")).toHaveCount(0);
  await expect(
    actionEditor.getByTestId("config-field-data"),
    "the new kind's data field must start empty, not carry over createEntry's text",
  ).toHaveValue("{}");

  await context.close();
});

test("editing an existing workflow loads its stored trigger and action config back into the fields", async ({
  browser,
}) => {
  const { api, workspaceId, appId } = await freshApp();

  const created = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/workflows`, {
    data: {
      name: "Nightly sweep",
      trigger: { kind: "schedule", cron: "30 2 * * *" },
      actions: [{ kind: "webhook", config: { url: "https://example.com/nightly" } }],
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();

  const { context, page } = await openWorkflows(
    browser,
    api,
    `/w/${workspaceId}/a/${appId}/workflows`,
  );
  await page.getByRole("button", { name: "Edit", exact: true }).click();

  await expect(page.getByTestId("workflow-trigger-kind")).toHaveValue("schedule");
  await expect(
    page.getByTestId("workflow-trigger-controls").getByTestId("config-field-cron"),
  ).toHaveValue("30 2 * * *");

  // The one existing step auto-expands (a fresh workflow with zero steps is
  // the case with nothing to expand).
  const actionEditor = page.getByTestId("workflow-action-editor");
  await expect(actionEditor.getByTestId("workflow-action-kind")).toHaveValue("webhook");
  await expect(actionEditor.getByTestId("config-field-url")).toHaveValue(
    "https://example.com/nightly",
  );

  await context.close();
});

/**
 * The conditional step, in the editor.
 *
 * The engine half is proved in `workflow-conditions.spec.ts`; this is the
 * other failure this repo keeps meeting — a feature that works on the wire
 * and cannot be reached from a screen. It also asserts the badge, because a
 * guard a maker cannot see from the collapsed chain is a workflow that looks
 * like it runs on everything and quietly does not.
 */
test("a step condition can be built in the editor, is visible on the chain, and is saved", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const amount = await createField(api, workspaceId, appId, tableId, "number", "Amount");

  const { context, page } = await openWorkflows(
    browser,
    api,
    `/w/${workspaceId}/a/${appId}/workflows`,
  );

  await page.getByRole("button", { name: /new workflow/i }).click();
  await page.getByPlaceholder("Workflow name").fill("Only the big ones");

  const triggerControls = page.getByTestId("workflow-trigger-controls");
  await triggerControls.getByTestId("workflow-trigger-kind").selectOption("entryCreated");
  await triggerControls.getByTestId("config-field-typeId").selectOption(tableId);

  await page.getByTitle("Insert a step here").click();
  const actionEditor = page.getByTestId("workflow-action-editor");
  await actionEditor.getByTestId("workflow-action-kind").selectOption("webhook");
  await actionEditor.getByTestId("config-field-url").fill("https://example.com/big");

  // The condition section only appears once the trigger names a table — there
  // is no record to ask about otherwise.
  const condition = page.getByTestId("workflow-step-condition");
  await expect(condition).toBeVisible();
  await condition.getByRole("button", { name: /^\+ condition$/ }).click();
  // The group's own all/any picker is the first select; the condition row's
  // field picker is the second.
  await condition.locator("select").nth(1).selectOption(amount.id);

  await expect(
    page.getByTestId("workflow-step-condition-badge"),
    "a step with a condition says so on the chain",
  ).toContainText(/only when 1 condition/i);

  await page.getByRole("button", { name: /create workflow/i }).click();
  await expect(page.getByText("Only the big ones")).toBeVisible();

  const stored = (await (
    await api.get(`/api/workspaces/${workspaceId}/applications/${appId}/workflows`)
  ).json()) as { name: string; actions: { when?: { conditions: { fieldId: string }[] } }[] }[];
  const workflow = stored.find((w) => w.name === "Only the big ones")!;
  expect(
    workflow.actions[0]!.when?.conditions[0]!.fieldId,
    "the condition reaches the server on the step, beside its config",
  ).toBe(amount.id);

  await context.close();
});
