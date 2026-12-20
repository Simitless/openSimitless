import { expect, test } from "./fixtures";
import { createField, dataOf, entryPath, freshApp, oneEntryPath } from "./helpers";

/**
 * B153 — a record's history holds the changes an automation made, says which
 * automation made them, and can be restored from like any other row.
 *
 * Before, the engine wrote the record and nothing else: the history drawer
 * showed the value change with nothing between the last person's edit and
 * now, and restoring could only reach the people's versions (#502).
 */
test("an automation's change is in the record's history, under its name, and can be undone", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const stage = await createField(api, workspaceId, appId, tableId, "text", "Stage");
  const workflow = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/workflows`,
    {
      data: {
        name: "Mark seen",
        enabled: true,
        trigger: { kind: "entryCreated", typeId: tableId },
        actions: [{ kind: "updateEntry", config: { data: { [stage.id]: "seen" } } }],
      },
    },
  );
  expect(workflow.status(), await workflow.text()).toBe(201);

  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [stage.id]: "new" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id: entryId } = (await created.json()) as { id: string };
  const record = oneEntryPath(workspaceId, appId, tableId, entryId);
  const stageNow = async () =>
    dataOf(
      ((await (await api.get(record)).json()) as { entry: { data: Record<string, unknown> } })
        .entry,
    )[stage.id];
  const historyPath = `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}/history`;

  type Row = {
    id: string;
    action: string;
    changedByKind: string;
    changedByLabel: string;
    viaDomain: string | null;
    data: Record<string, unknown>;
  };
  const automationRow = async () => {
    const rows = (await (await api.get(historyPath)).json()) as Row[];
    return rows.find((row) => row.changedByKind === "automation");
  };
  await expect.poll(automationRow, { timeout: 15_000 }).toBeTruthy();
  const row = (await automationRow())!;
  expect(row).toMatchObject({
    action: "updated",
    changedByLabel: "Mark seen",
    viaDomain: null,
  });
  // As a person's edit: the record as it was before the change.
  expect(JSON.stringify(row.data)).toContain("new");
  expect(await stageNow()).toBe("seen");

  // The person who created it is still a person.
  const rows = (await (await api.get(historyPath)).json()) as Row[];
  expect(rows.find((each) => each.action === "created")?.changedByKind).toBe("person");

  // The drawer says it was the automation, by name.
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}/t/${tableId}/e/${entryId}`);
  await page.getByRole("button", { name: /History/ }).click();
  await expect(page.getByTestId("history-automation")).toHaveText("workflow “Mark seen”");
  await context.close();

  // Restoring that row undoes what the automation did.
  const restored = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}/restore/${row.id}`,
    { data: {} },
  );
  expect(restored.ok(), await restored.text()).toBeTruthy();
  expect(await stageNow()).toBe("new");
});
