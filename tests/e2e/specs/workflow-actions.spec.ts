import { expect, test } from "@playwright/test";
import { createField, createTable, dataOf, entryPath, freshApp } from "./helpers";

/**
 * What the workflow engine's actions actually do (M44 P1).
 *
 * The engine's four actions were a `switch` with the whole server in scope and
 * — apart from the SSRF refusal in `workflow-ssrf.spec.ts` — no test that ran
 * any of them. `engine.test.ts` covers template resolution and
 * `assertPublicUrl` directly, which is to say it passes whether or not the
 * dispatch works at all.
 *
 * That gap is why this exists. It is written against behaviour that predates
 * the plugin refactor, so it holds the refactor to the engine it replaced
 * rather than to itself.
 */
async function waitFor<T>(read: () => Promise<T | undefined>, message: string): Promise<T> {
  for (let attempt = 0; attempt < 25; attempt++) {
    const value = await read();
    if (value !== undefined) return value;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(message);
}

test("createEntry writes a record into another table, with placeholders resolved", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");

  const log = await createTable(api, workspaceId, appId, "Audit log");
  const note = await createField(api, workspaceId, appId, log.id, "text", "Note");

  const workflow = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/workflows`,
    {
      data: {
        name: "Log new records",
        enabled: true,
        trigger: { kind: "entryCreated", typeId: tableId },
        actions: [
          {
            kind: "createEntry",
            config: { typeId: log.id, data: { [note.id]: "created: {{" + name.id + "}}" } },
          },
        ],
      },
    },
  );
  expect(workflow.status(), await workflow.text()).toBe(201);

  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name.id]: "Ada" } },
  });
  expect(created.status(), await created.text()).toBe(201);

  const row = await waitFor(async () => {
    const rows = (await (
      await api.get(`${entryPath(workspaceId, appId)}?typeId=${log.id}`)
    ).json()) as { data: Record<string, unknown> }[];
    return rows[0];
  }, "the workflow should have written an audit row");

  expect(dataOf(row)[note.id], "the {{fieldId}} placeholder is resolved").toBe("created: Ada");
});

test("updateEntry patches the triggering record, and its writes are validated", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const stage = await createField(api, workspaceId, appId, tableId, "dropdownselect", "Stage", {
    options: ["new", "seen"],
  });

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
    data: { typeId: tableId, data: { [name.id]: "Grace", [stage.id]: "new" } },
  });
  const entryId = ((await created.json()) as { id: string }).id;

  const patched = await waitFor(async () => {
    const rows = (await (
      await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`)
    ).json()) as { id: string; data: Record<string, unknown> }[];
    const row = rows.find((candidate) => candidate.id === entryId);
    return row && dataOf(row)[stage.id] === "seen" ? row : undefined;
  }, "the workflow should have marked the record seen");

  expect(dataOf(patched)[name.id], "the untouched field survives the patch").toBe("Grace");
});

/**
 * The write pipeline is not optional for a workflow. An action that could write
 * past normalize + validate would put data into a table that no API write could
 * — which is the whole reason the engine ran its writes through it, and the
 * reason the plugin contract hands out `createEntry` rather than a database
 * handle.
 */
test("an action cannot write a value the field would refuse", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const stage = await createField(api, workspaceId, appId, tableId, "dropdownselect", "Stage", {
    options: ["new", "seen"],
  });

  await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/workflows`, {
    data: {
      name: "Write nonsense",
      enabled: true,
      trigger: { kind: "entryCreated", typeId: tableId },
      // "archived" is not one of the configured options.
      actions: [{ kind: "updateEntry", config: { data: { [stage.id]: "archived" } } }],
    },
  });

  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name.id]: "Hopper", [stage.id]: "new" } },
  });
  expect(created.status(), await created.text()).toBe(201);
  const entryId = ((await created.json()) as { id: string }).id;

  // Give the action time to run and be refused.
  await new Promise((resolve) => setTimeout(resolve, 1200));
  const rows = (await (
    await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`)
  ).json()) as { id: string; data: Record<string, unknown> }[];
  const row = rows.find((candidate) => candidate.id === entryId)!;
  expect(dataOf(row)[stage.id], "the refused write must not land").toBe("new");
});

/**
 * The registry is what makes an action an extension point: the editor asks the
 * deployment what it can do rather than being told at build time. A package
 * that ships a Slack action appears here without a UI change — which is also
 * what M45's visual editor will render each step's form from.
 */
test("the deployment advertises its workflow actions, with their config shape", async () => {
  const { api } = await freshApp();
  const response = await api.get("/api/meta/workflow-actions");
  expect(response.ok(), await response.text()).toBeTruthy();
  const actions = (await response.json()) as {
    kind: string;
    label: string;
    configFields: { key: string; kind: string; required?: boolean }[];
  }[];

  expect(actions.map((action) => action.kind).sort()).toEqual([
    "ai",
    "createEntry",
    "updateEntry",
    "webhook",
  ]);
  const webhook = actions.find((action) => action.kind === "webhook")!;
  expect(webhook.label).toBe("Call a webhook");
  expect(webhook.configFields).toEqual([{ key: "url", label: "URL", kind: "url", required: true }]);
});
