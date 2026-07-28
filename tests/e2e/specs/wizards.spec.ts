import { expect, test } from "@playwright/test";
import { addMember, createField, entryPath, freshApp, oneEntryPath } from "./helpers";

/**
 * M57 guided wizards — the legacy human-guided "workflows": ordered form
 * steps with a journal per run. The records themselves go through the normal
 * entry routes; the wizard endpoints only validate and journal progression.
 */

function wizardsPath(workspaceId: string, appId: string): string {
  return `/api/workspaces/${workspaceId}/applications/${appId}/wizards`;
}

async function setup() {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const status = await createField(api, workspaceId, appId, tableId, "text", "Status");
  return { api, workspaceId, appId, tableId, name: name.id, status: status.id };
}

test("a two-step run: create, then edit the created record, journalled", async () => {
  const { api, workspaceId, appId, tableId, name, status } = await setup();

  const created = await api.post(wizardsPath(workspaceId, appId), {
    data: {
      name: "Intake",
      welcomeText: "Welcome!",
      exitText: "All done.",
      steps: [
        { id: "s1", kind: "create", typeId: tableId, fields: [name] },
        { id: "s2", kind: "edit", typeId: tableId, targetStepId: "s1", fields: [status] },
      ],
    },
  });
  expect(created.status(), await created.text()).toBe(201);
  const wizard = (await created.json()) as { id: string };

  const started = await api.post(`${wizardsPath(workspaceId, appId)}/${wizard.id}/runs`, {
    data: {},
  });
  expect(started.status(), await started.text()).toBe(201);
  const run = (await started.json()) as { id: string; currentStep: number; status: string };
  expect(run.status).toBe("active");
  expect(run.currentStep).toBe(0);

  // Step 1: the record is created through the ordinary entries route…
  const entry = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name]: "Ada" } },
  });
  const entryId = ((await entry.json()) as { id: string }).id;

  // …and reported to the run.
  const advanced1 = await api.post(
    `${wizardsPath(workspaceId, appId)}/${wizard.id}/runs/${run.id}/advance`,
    { data: { stepId: "s1", entryId } },
  );
  expect(advanced1.ok(), await advanced1.text()).toBeTruthy();
  const afterStep1 = (await advanced1.json()) as {
    currentStep: number;
    status: string;
    execOrder: { stepId: string; entryId?: string }[];
  };
  expect(afterStep1.currentStep).toBe(1);
  expect(afterStep1.status).toBe("active");
  expect(afterStep1.execOrder[0]).toMatchObject({ stepId: "s1", entryId });

  // Step 2 edits the same record, then completes the run.
  await api.patch(oneEntryPath(workspaceId, appId, tableId, entryId), {
    data: { data: { [status]: "reviewed" } },
  });
  const advanced2 = await api.post(
    `${wizardsPath(workspaceId, appId)}/${wizard.id}/runs/${run.id}/advance`,
    { data: { stepId: "s2", entryId } },
  );
  expect(advanced2.ok(), await advanced2.text()).toBeTruthy();
  const done = (await advanced2.json()) as { status: string; finishedAt: string | null };
  expect(done.status).toBe("done");
  expect(done.finishedAt).toBeTruthy();
});

test("refuses out-of-order steps, wrong-type records, and double completion", async () => {
  const { api, workspaceId, appId, tableId, name } = await setup();

  // A second table to produce a wrong-type record.
  const other = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/types`, {
    data: { kind: "object", name: "Other" },
  });
  const otherId = ((await other.json()) as { id: string }).id;

  const wizard = (await (
    await api.post(wizardsPath(workspaceId, appId), {
      data: {
        name: "Strict",
        steps: [
          { id: "a", kind: "create", typeId: tableId, fields: [name] },
          { id: "b", kind: "edit", typeId: tableId, targetStepId: "a" },
        ],
      },
    })
  ).json()) as { id: string };
  const run = (await (
    await api.post(`${wizardsPath(workspaceId, appId)}/${wizard.id}/runs`, { data: {} })
  ).json()) as { id: string };

  const entry = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name]: "x" } },
  });
  const entryId = ((await entry.json()) as { id: string }).id;
  const wrongType = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: otherId, data: {} },
  });
  const wrongTypeId = ((await wrongType.json()) as { id: string }).id;

  // Wrong step order.
  const outOfOrder = await api.post(
    `${wizardsPath(workspaceId, appId)}/${wizard.id}/runs/${run.id}/advance`,
    { data: { stepId: "b", entryId } },
  );
  expect(outOfOrder.status()).toBe(409);

  // Record of another type. 404 rather than 400 since M61 step 5b: the step
  // names the table, and a record of another table simply is not in it — the
  // refusal is the same, the reason it gives is more literal.
  const badType = await api.post(
    `${wizardsPath(workspaceId, appId)}/${wizard.id}/runs/${run.id}/advance`,
    { data: { stepId: "a", entryId: wrongTypeId } },
  );
  expect(badType.status()).toBe(404);

  // Same step twice: the second attempt is no longer current.
  await api.post(`${wizardsPath(workspaceId, appId)}/${wizard.id}/runs/${run.id}/advance`, {
    data: { stepId: "a", entryId },
  });
  const repeat = await api.post(
    `${wizardsPath(workspaceId, appId)}/${wizard.id}/runs/${run.id}/advance`,
    { data: { stepId: "a", entryId } },
  );
  expect(repeat.status()).toBe(409);
});

test("definition validation: an edit step must target an earlier create step", async () => {
  const { api, workspaceId, appId, tableId } = await setup();
  const res = await api.post(wizardsPath(workspaceId, appId), {
    data: {
      name: "Broken",
      steps: [{ id: "e", kind: "edit", typeId: tableId, targetStepId: "nope" }],
    },
  });
  expect(res.status()).toBe(400);
  expect(await res.text()).toContain("earlier");
});

test("cancel keeps the journal position; viewers cannot start runs", async () => {
  const { api, workspaceId, appId, tableId, name } = await setup();
  const wizard = (await (
    await api.post(wizardsPath(workspaceId, appId), {
      data: {
        name: "Cancellable",
        steps: [
          { id: "s1", kind: "create", typeId: tableId, fields: [name] },
          { id: "s2", kind: "edit", typeId: tableId, targetStepId: "s1" },
        ],
      },
    })
  ).json()) as { id: string };
  const run = (await (
    await api.post(`${wizardsPath(workspaceId, appId)}/${wizard.id}/runs`, { data: {} })
  ).json()) as { id: string };

  const entry = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name]: "partial" } },
  });
  await api.post(`${wizardsPath(workspaceId, appId)}/${wizard.id}/runs/${run.id}/advance`, {
    data: { stepId: "s1", entryId: ((await entry.json()) as { id: string }).id },
  });

  const cancelled = await api.post(
    `${wizardsPath(workspaceId, appId)}/${wizard.id}/runs/${run.id}/cancel`,
    { data: {} },
  );
  expect(cancelled.ok(), await cancelled.text()).toBeTruthy();
  const state = (await cancelled.json()) as { status: string; currentStep: number };
  expect(state.status).toBe("cancelled");
  expect(state.currentStep, "cancel keeps the position (legacy behaviour)").toBe(1);

  // A cancelled run refuses further steps (well-formed but nonexistent id).
  const after = await api.post(
    `${wizardsPath(workspaceId, appId)}/${wizard.id}/runs/${run.id}/advance`,
    { data: { stepId: "s2", entryId: `rec_${"0".repeat(26)}` } },
  );
  expect([404, 409]).toContain(after.status());

  // Strict typed ids: a bare uuid (or a wrong-entity id) fails validation
  // with a teaching message, before any semantic check.
  const badId = await api.post(
    `${wizardsPath(workspaceId, appId)}/${wizard.id}/runs/${run.id}/advance`,
    { data: { stepId: "s2", entryId: "00000000-0000-0000-0000-000000000000" } },
  );
  expect(badId.status()).toBe(400);
  expect(await badId.text()).toContain("expected a entry id (rec_");

  const viewer = await addMember(api, workspaceId, "viewer");
  const denied = await viewer.api.post(`${wizardsPath(workspaceId, appId)}/${wizard.id}/runs`, {
    data: {},
  });
  expect(denied.status()).toBe(403);
});
