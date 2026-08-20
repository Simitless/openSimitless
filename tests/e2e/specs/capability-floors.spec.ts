import { expect, test } from "@playwright/test";
import { addMember, createField, entryPath, freshApp } from "./helpers";

/**
 * A capability that no route enforces is a control that lies.
 *
 * `ROLE_CAPABILITIES` puts `dashboard.edit` and `workflow.edit` at the **admin**
 * floor, and the custom-roles UI (M56) renders both as ticks an admin can grant
 * or withhold. No route consulted either, so the floor existed in the catalogue
 * and nowhere else: any member could add, rewrite or delete a dashboard, and —
 * worse — author an automation, which runs with the system's authority rather
 * than the author's.
 *
 * Eleven of the twenty-eight declared capabilities were referenced nowhere
 * outside the catalogue. `capabilities.test.ts` now fails the build if that set
 * changes without a stated reason; these are the two whose floor was meant to
 * bite, asserted through a real request.
 */
test("a member cannot author dashboards or automations, and an admin can", async () => {
  const { api: owner, workspaceId, appId } = await freshApp();
  const member = await addMember(owner, workspaceId, "member");
  const admin = await addMember(owner, workspaceId, "admin");

  const dashboards = `/api/workspaces/${workspaceId}/applications/${appId}/dashboards`;
  const refused = await member.api.post(dashboards, { data: { name: "Mine" } });
  expect(refused.status(), "a member created a dashboard").toBe(403);
  expect(await refused.text()).toContain("dashboard.edit");

  const allowed = await admin.api.post(dashboards, { data: { name: "Theirs" } });
  expect(allowed.ok(), await allowed.text()).toBeTruthy();
  const { id: dashboardId } = (await allowed.json()) as { id: string };

  // Editing and deleting carry the same floor — a gate on create alone would
  // leave the other two doors open.
  const patched = await member.api.patch(`${dashboards}/${dashboardId}`, {
    data: { name: "Renamed by a member" },
  });
  expect(patched.status(), "a member renamed somebody's dashboard").toBe(403);
  const deleted = await member.api.delete(`${dashboards}/${dashboardId}`);
  expect(deleted.status(), "a member deleted somebody's dashboard").toBe(403);

  // Reading stays open: a dashboard is what a member opens.
  const listed = await member.api.get(dashboards);
  expect(listed.ok(), await listed.text()).toBeTruthy();

  const workflows = `/api/workspaces/${workspaceId}/applications/${appId}/workflows`;
  const authored = await member.api.post(workflows, {
    data: { name: "Exfiltrate", trigger: { kind: "manual" }, actions: [] },
  });
  expect(authored.status(), "a member authored an automation").toBe(403);
  expect(await authored.text()).toContain("workflow.edit");
});

/**
 * Running an automation is a use of the app, not a change to it, so `/run`
 * keeps its member floor. What it needed was the other check: a run loads the
 * record's whole data into the workflow context, where a step can email it or
 * POST it to a webhook — so "run this against that row" is a read of that row
 * with extra steps.
 */
test("a manual workflow run cannot reach a record the runner may not read", async () => {
  const { api: owner, workspaceId, appId, tableId } = await freshApp();
  const amount = await createField(owner, workspaceId, appId, tableId, "number", "Amount");
  const created = await owner.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [amount.id]: 42 } },
  });
  const { id: entryId } = (await created.json()) as { id: string };

  const workflow = await owner.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/workflows`,
    {
      data: { name: "Manual", trigger: { kind: "manual" }, actions: [] },
    },
  );
  expect(workflow.ok(), await workflow.text()).toBeTruthy();
  const { id: workflowId } = (await workflow.json()) as { id: string };

  // Own-rows-only, and the record belongs to the owner.
  await owner.patch(`/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}`, {
    data: { config: { rowLevel: { read: true } } },
  });

  const member = await addMember(owner, workspaceId, "member");
  const ran = await member.api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/workflows/${workflowId}/run`,
    { data: { entryId, typeId: tableId } },
  );
  expect(ran.status(), "a member ran a workflow over a record they may not read").toBe(404);
});
