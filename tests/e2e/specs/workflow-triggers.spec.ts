import { type APIRequestContext, expect, test } from "@playwright/test";
import { createField, createTable, dataOf, entryPath, freshApp, oneEntryPath } from "./helpers";

/**
 * When a workflow runs (M44 P1) — the trigger side.
 *
 * Which workflows a write wakes up was two comparisons inside a database loop
 * (`workflow.trigger.kind !== eventKind`, then a typeId check), and nothing
 * exercised either: the closest test was `scheduler.test.ts`, which called the
 * cron helper directly and so passed whether or not the scan used it.
 *
 * The first four tests describe the engine as it was before triggers became
 * plugins, so they hold the refactor to it rather than to itself.
 */
async function makeWorkflow(
  api: APIRequestContext,
  workspaceId: string,
  appId: string,
  body: Record<string, unknown>,
) {
  const response = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/workflows`,
    { data: body },
  );
  return response;
}

/** Rows of `typeId`, once there are `atLeast` of them or the wait runs out. */
async function rowsOf(
  api: APIRequestContext,
  workspaceId: string,
  appId: string,
  typeId: string,
  atLeast: number,
): Promise<{ id: string; data: Record<string, unknown> }[]> {
  let rows: { id: string; data: Record<string, unknown> }[] = [];
  for (let attempt = 0; attempt < 25; attempt++) {
    rows = (await (
      await api.get(`${entryPath(workspaceId, appId)}?typeId=${typeId}`)
    ).json()) as typeof rows;
    if (rows.length >= atLeast) return rows;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  return rows;
}

test("an entryCreated workflow fires for its own table and no other", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const watched = tableId;
  const other = (await createTable(api, workspaceId, appId, "Not watched")).id;
  await createField(api, workspaceId, appId, other, "text", "Name");

  const log = await createTable(api, workspaceId, appId, "Audit log");
  const note = await createField(api, workspaceId, appId, log.id, "text", "Note");

  const created = await makeWorkflow(api, workspaceId, appId, {
    name: "Log watched writes",
    enabled: true,
    trigger: { kind: "entryCreated", typeId: watched },
    actions: [{ kind: "createEntry", config: { typeId: log.id, data: { [note.id]: "fired" } } }],
  });
  expect(created.status(), await created.text()).toBe(201);

  // A write to the table nobody is watching.
  const ignored = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: other, data: {} },
  });
  expect(ignored.status(), await ignored.text()).toBe(201);
  await new Promise((resolve) => setTimeout(resolve, 1200));
  expect(
    (await rowsOf(api, workspaceId, appId, log.id, 0)).length,
    "a write to another table must not wake this workflow",
  ).toBe(0);

  // …and one to the table it watches.
  const watchedWrite = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: watched, data: {} },
  });
  expect(watchedWrite.status(), await watchedWrite.text()).toBe(201);
  const rows = await rowsOf(api, workspaceId, appId, log.id, 1);
  expect(rows.length, "its own table does").toBe(1);
  expect(dataOf(rows[0]!)[note.id]).toBe("fired");
});

test("an entryCreated workflow with no table configured fires for every table", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const other = (await createTable(api, workspaceId, appId, "Anything")).id;

  const log = await createTable(api, workspaceId, appId, "Audit log");
  const note = await createField(api, workspaceId, appId, log.id, "text", "Note");

  const created = await makeWorkflow(api, workspaceId, appId, {
    name: "Log everything",
    enabled: true,
    // No typeId: the engine's `if (trigger.typeId && …)` meant "any table".
    trigger: { kind: "entryCreated" },
    actions: [{ kind: "createEntry", config: { typeId: log.id, data: { [note.id]: "fired" } } }],
  });
  expect(created.status(), await created.text()).toBe(201);

  for (const typeId of [tableId, other]) {
    const write = await api.post(entryPath(workspaceId, appId), { data: { typeId, data: {} } });
    expect(write.status(), await write.text()).toBe(201);
  }
  // Two writes, two log rows — and not four, which is what a workflow firing
  // on its own audit writes would give (the engine's depth guard).
  const rows = await rowsOf(api, workspaceId, appId, log.id, 2);
  expect(rows.length).toBe(2);
});

test("entryUpdated fires on an edit and not on a create", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");

  const log = await createTable(api, workspaceId, appId, "Audit log");
  const note = await createField(api, workspaceId, appId, log.id, "text", "Note");

  const created = await makeWorkflow(api, workspaceId, appId, {
    name: "Log edits",
    enabled: true,
    trigger: { kind: "entryUpdated", typeId: tableId },
    actions: [
      {
        kind: "createEntry",
        config: { typeId: log.id, data: { [note.id]: "now {{" + name.id + "}}" } },
      },
    ],
  });
  expect(created.status(), await created.text()).toBe(201);

  const write = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name.id]: "before" } },
  });
  expect(write.status(), await write.text()).toBe(201);
  const entryId = ((await write.json()) as { id: string }).id;

  await new Promise((resolve) => setTimeout(resolve, 1200));
  expect(
    (await rowsOf(api, workspaceId, appId, log.id, 0)).length,
    "creating a record is not updating one",
  ).toBe(0);

  const patched = await api.patch(oneEntryPath(workspaceId, appId, tableId, entryId), {
    data: { data: { [name.id]: "after" } },
  });
  expect(patched.status(), await patched.text()).toBe(200);

  const rows = await rowsOf(api, workspaceId, appId, log.id, 1);
  expect(rows.length).toBe(1);
  expect(dataOf(rows[0]!)[note.id], "the run sees the record as it now is").toBe("now after");
});

test("a manual workflow is not woken by a write, but still runs when asked", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const log = await createTable(api, workspaceId, appId, "Audit log");
  const note = await createField(api, workspaceId, appId, log.id, "text", "Note");

  const created = await makeWorkflow(api, workspaceId, appId, {
    name: "Only when asked",
    enabled: true,
    trigger: { kind: "manual" },
    actions: [{ kind: "createEntry", config: { typeId: log.id, data: { [note.id]: "fired" } } }],
  });
  expect(created.status(), await created.text()).toBe(201);
  const workflowId = ((await created.json()) as { id: string }).id;

  const write = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: {} },
  });
  expect(write.status(), await write.text()).toBe(201);
  await new Promise((resolve) => setTimeout(resolve, 1200));
  expect((await rowsOf(api, workspaceId, appId, log.id, 0)).length).toBe(0);

  const ran = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/workflows/${workflowId}/run`,
    { data: {} },
  );
  expect(ran.status(), await ran.text()).toBe(200);
  expect((await rowsOf(api, workspaceId, appId, log.id, 1)).length).toBe(1);
});

/**
 * The registry is what makes a trigger an extension point: an inbound webhook,
 * a record reaching a state, a connector finishing a sync are all "another
 * object in a list" rather than another `case` in two files.
 */
test("the deployment advertises what can start a workflow", async () => {
  const { api } = await freshApp();
  const response = await api.get("/api/meta/workflow-triggers");
  expect(response.ok(), await response.text()).toBeTruthy();
  const triggers = (await response.json()) as {
    kind: string;
    label: string;
    events: string[];
    scheduled: boolean;
    configFields: { key: string; kind: string }[];
  }[];

  expect(triggers.map((trigger) => trigger.kind).sort()).toEqual([
    "entryCreated",
    "entryUpdated",
    "manual",
    "schedule",
  ]);

  const byKind = Object.fromEntries(triggers.map((trigger) => [trigger.kind, trigger]));
  expect(byKind.entryCreated?.events).toEqual(["entryCreated"]);
  expect(byKind.schedule?.scheduled, "the scan asks this one whether it is due").toBe(true);
  expect(byKind.schedule?.configFields.map((field) => field.key)).toEqual(["cron", "typeId"]);
  // Manual is started by nothing: that is its entire definition, and the
  // editor can tell without a hard-coded list of which kinds are automatic.
  expect(byKind.manual?.events).toEqual([]);
  expect(byKind.manual?.scheduled).toBe(false);
});

/**
 * The registry decides what a deployment can run, so it is the registry that
 * answers "no" — and it can say what the alternatives are, which the enum this
 * replaced could not. The enum also made the M44 registries unreachable: a
 * deployment that installed a Slack-action package could dispatch it but never
 * save a workflow that used it, because the request died at the schema.
 */
test("a kind no plugin claims is refused, and the refusal names what exists", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();

  const badTrigger = await makeWorkflow(api, workspaceId, appId, {
    name: "Nope",
    trigger: { kind: "whenPigsFly", typeId: tableId },
    actions: [],
  });
  expect(badTrigger.status()).toBe(400);
  const triggerError = ((await badTrigger.json()) as { error: string }).error;
  expect(triggerError).toContain('unknown trigger kind "whenPigsFly"');
  expect(triggerError).toContain("schedule");

  const badAction = await makeWorkflow(api, workspaceId, appId, {
    name: "Nope",
    trigger: { kind: "manual" },
    actions: [{ kind: "postToSlack", config: {} }],
  });
  expect(badAction.status()).toBe(400);
  const actionError = ((await badAction.json()) as { error: string }).error;
  expect(actionError).toContain('unknown action kind "postToSlack"');
  expect(actionError).toContain("webhook");

  // The same check on the way in through PATCH, which is the other door.
  const ok = await makeWorkflow(api, workspaceId, appId, {
    name: "Fine",
    trigger: { kind: "manual" },
    actions: [],
  });
  const workflowId = ((await ok.json()) as { id: string }).id;
  const patched = await api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/workflows/${workflowId}`,
    { data: { actions: [{ kind: "postToSlack", config: {} }] } },
  );
  expect(patched.status()).toBe(400);
});

/**
 * A trigger's own settings have to survive being saved, or a third-party
 * trigger is configurable only in theory. The stored trigger object *is* the
 * plugin's config, and a strict schema would have dropped every key the
 * built-ins don't have — silently, on save.
 */
test("a trigger keeps configuration the built-ins know nothing about", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const created = await makeWorkflow(api, workspaceId, appId, {
    name: "Keeps its settings",
    trigger: { kind: "entryCreated", typeId: tableId, onlyWhenFieldChanges: "typ_x", debounce: 30 },
    actions: [],
  });
  expect(created.status(), await created.text()).toBe(201);
  const stored = (await created.json()) as { trigger: Record<string, unknown> };
  expect(stored.trigger.onlyWhenFieldChanges).toBe("typ_x");
  expect(stored.trigger.debounce).toBe(30);
});
