import { type Browser, expect, test } from "./fixtures";
import { addMember, createField, freshApp, selectWhenReady } from "./helpers";

/**
 * M57 P2: the wizard editor moved off a hand-rolled `<ul>` onto the same
 * react-flow canvas M45 built for workflows, gained a `notify` step kind
 * (a templated email, sent server-side), and per-wizard start/cancel
 * restriction. `wizards.spec.ts`/`wizard-resume.spec.ts` cover the run
 * journal entirely through the raw API; this drives the maker-facing side —
 * building a wizard on the canvas and restricting who may run it.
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

test("building a wizard on the canvas: a create step then a notify step, run to completion", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");

  const { context, page } = await openWorkflows(
    browser,
    api,
    `/w/${workspaceId}/a/${appId}/workflows`,
  );

  await page.getByPlaceholder("New wizard name").fill("Onboarding");
  await page.getByRole("button", { name: "Add wizard" }).click();

  const editor = page.getByTestId("wizard-editor");
  await expect(editor).toBeVisible();

  // First step: create a record, showing only the Name field.
  await editor.getByTitle("Insert a step here").first().click();
  const stepEditor = editor.getByTestId("wizard-step-editor");
  await selectWhenReady(stepEditor.getByTestId("wizard-step-type"), tableId);
  await stepEditor.getByRole("button", { name: "Name", exact: true }).click();

  // Second step, inserted after the first: notify, templated off the record
  // the first step just produced.
  await editor.getByTitle("Insert a step here").nth(1).click();
  await selectWhenReady(stepEditor.getByTestId("wizard-step-kind"), "notify");
  await stepEditor.getByTestId("wizard-notify-to").fill("ops@example.com");
  await stepEditor.getByTestId("wizard-notify-subject").fill(`New signup: {{${name.id}}}`);

  // A throwaway third step, only to exercise each node's move/remove
  // controls — real <button>s as of this pass (they used to be role="button"
  // spans nested *inside* the row's own toggle <button>, which is invalid
  // HTML and made them unreliable to reach at all). Removed before it's
  // ever moved, so it can't swap places with (and get confused for) the
  // notify step — move/remove is exercised separately, as a round trip that
  // restores the original [create, notify] order.
  await editor.getByTitle("Insert a step here").last().click();
  await selectWhenReady(stepEditor.getByTestId("wizard-step-type"), tableId);
  await expect(editor.getByTitle("Remove")).toHaveCount(3);
  await editor.getByTitle("Remove").last().click();
  await expect(editor.getByTitle("Remove")).toHaveCount(2);

  // Move the notify step (now last) up, then back down — a full round trip
  // that ends in the same [create, notify] order the rest of this test
  // relies on.
  await editor.getByTitle("Move up").last().click();
  await editor.getByTitle("Move down").first().click();

  await page.getByRole("button", { name: "Save wizard" }).click();
  await expect(page.getByText("Onboarding")).toBeVisible();
  await expect(page.getByText("2 steps")).toBeVisible();

  await page.getByRole("button", { name: "▶ Run" }).click();
  await page.getByLabel("Name").fill("Ada");
  await page.getByRole("button", { name: "Save" }).click();

  // The notify step has no form — it auto-fires server-side (log-only
  // fallback in this environment, per `email.ts`) and the run completes.
  await expect(page.getByText(/Done —/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("1 record(s) touched")).toBeVisible();

  await context.close();
});

test("restricting a wizard to a specific member gates start, independent of the workspace-wide capability", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");

  const created = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/wizards`, {
    data: {
      name: "Restricted",
      steps: [{ id: "s1", kind: "create", typeId: tableId, fields: [name.id] }],
    },
  });
  expect(created.status(), await created.text()).toBe(201);
  const wizard = (await created.json()) as { id: string };

  const allowed = await addMember(api, workspaceId, "member");
  const members = (await (await api.get(`/api/workspaces/${workspaceId}/members`)).json()) as {
    userId: string;
    email: string;
  }[];
  const allowedUserId = members.find((member) => member.email === allowed.email)!.userId;

  const { context, page } = await openWorkflows(
    browser,
    api,
    `/w/${workspaceId}/a/${appId}/workflows`,
  );
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  const editor = page.getByTestId("wizard-editor");
  await editor.getByTestId("wizard-restrict-toggle").check();
  await editor.getByTestId(`wizard-restrict-member-${allowedUserId}`).check();
  await page.getByRole("button", { name: "Save wizard" }).click();
  await expect(editor).toHaveCount(0);
  await context.close();

  // Added AFTER saving, so it was never a candidate the checkbox could have
  // picked — a clean way to assert the OTHER member specifically.
  const blocked = await addMember(api, workspaceId, "member");

  const allowedStart = await allowed.api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/wizards/${wizard.id}/runs`,
    { data: {} },
  );
  expect(allowedStart.status(), await allowedStart.text()).toBe(201);

  const blockedStart = await blocked.api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/wizards/${wizard.id}/runs`,
    { data: {} },
  );
  expect(blockedStart.status()).toBe(403);

  // The owner who created the wizard bypasses the restriction (admin+).
  const ownerStart = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/wizards/${wizard.id}/runs`,
    { data: {} },
  );
  expect(ownerStart.status(), await ownerStart.text()).toBe(201);
});
