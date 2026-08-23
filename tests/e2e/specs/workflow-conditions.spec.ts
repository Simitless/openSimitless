import { expect, test } from "@playwright/test";
import { createField, createTable, dataOf, entryPath, freshApp, oneEntryPath } from "./helpers";

/**
 * The conditional step, walked end to end.
 *
 * Until this, a workflow was a straight line: every step ran for every record
 * the trigger matched, so "email the manager when it is over a thousand" was
 * two workflows with no way to say the second is the *else* of the first. A
 * step now carries an optional `when` filter — the same filter object a view
 * and a `valFilt` constraint carry — and only runs for records that match it.
 *
 * Written against outcomes rather than internals: what a workflow wrote, and
 * what it did not. A condition that quietly matched everything would pass a
 * test that only checked the matching case, so every assertion here has a
 * negative twin.
 */
async function waitFor<T>(read: () => Promise<T | undefined>, message: string): Promise<T> {
  for (let attempt = 0; attempt < 25; attempt++) {
    const value = await read();
    if (value !== undefined) return value;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(message);
}

/** The rows of a table, oldest first. */
async function rowsOf(
  api: Awaited<ReturnType<typeof freshApp>>["api"],
  workspaceId: string,
  appId: string,
  typeId: string,
): Promise<{ data: Record<string, unknown> }[]> {
  const response = await api.get(`${entryPath(workspaceId, appId)}?typeId=${typeId}`);
  return (await response.json()) as { data: Record<string, unknown> }[];
}

/**
 * One record, unwrapped.
 *
 * `GET .../entries/:id` answers `{entry, refs, users}` rather than the row —
 * relation values are resolved to labels alongside it. Reading `data` off the
 * envelope silently yields nothing, which looks exactly like an automation
 * that never ran; it cost two failing specs here before the engine's own trace
 * showed the conditions had been right all along.
 */
async function recordOf(
  api: Awaited<ReturnType<typeof freshApp>>["api"],
  workspaceId: string,
  appId: string,
  typeId: string,
  entryId: string,
): Promise<Record<string, unknown>> {
  const response = await api.get(oneEntryPath(workspaceId, appId, typeId, entryId));
  const body = (await response.json()) as { entry?: { data: Record<string, unknown> } };
  return body.entry ? dataOf(body.entry) : {};
}

/** Give a workflow that should do nothing a fair chance to do it anyway. */
async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 1200));
}

test("a step with a condition runs for the records that match it, and only those", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const amount = await createField(api, workspaceId, appId, tableId, "number", "Amount");

  const escalations = await createTable(api, workspaceId, appId, "Escalations");
  const note = await createField(api, workspaceId, appId, escalations.id, "text", "Note");

  const workflow = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/workflows`,
    {
      data: {
        name: "Escalate the big ones",
        enabled: true,
        trigger: { kind: "entryCreated", typeId: tableId },
        actions: [
          {
            kind: "createEntry",
            when: { match: "all", conditions: [{ fieldId: amount.id, op: "gt", value: 1000 }] },
            config: { typeId: escalations.id, data: { [note.id]: `over: {{${amount.id}}}` } },
          },
        ],
      },
    },
  );
  expect(workflow.status(), await workflow.text()).toBe(201);

  // Under the threshold first: if the condition were ignored, this row alone
  // would produce an escalation and the positive case below could not tell.
  const small = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [amount.id]: 200 } },
  });
  expect(small.status(), await small.text()).toBe(201);
  await settle();
  expect(
    await rowsOf(api, workspaceId, appId, escalations.id),
    "200 is not over 1000 — the step must not have run",
  ).toEqual([]);

  const large = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [amount.id]: 1500 } },
  });
  expect(large.status(), await large.text()).toBe(201);

  const escalation = await waitFor(
    async () => (await rowsOf(api, workspaceId, appId, escalations.id))[0],
    "1500 is over 1000 — the step should have run",
  );
  expect(dataOf(escalation)[note.id]).toBe("over: 1500");
});

test("two steps with opposite conditions are the if and the else", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const amount = await createField(api, workspaceId, appId, tableId, "number", "Amount");
  const route = await createField(api, workspaceId, appId, tableId, "text", "Routed to");

  const created = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/workflows`, {
    data: {
      name: "Route by size",
      enabled: true,
      trigger: { kind: "entryCreated", typeId: tableId },
      actions: [
        {
          kind: "updateEntry",
          when: { match: "all", conditions: [{ fieldId: amount.id, op: "gt", value: 1000 }] },
          config: { data: { [route.id]: "manager" } },
        },
        {
          kind: "updateEntry",
          when: { match: "all", conditions: [{ fieldId: amount.id, op: "lte", value: 1000 }] },
          config: { data: { [route.id]: "team" } },
        },
      ],
    },
  });
  expect(created.status(), await created.text()).toBe(201);

  for (const [value, expected] of [
    [1500, "manager"],
    [200, "team"],
  ] as const) {
    const entry = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [amount.id]: value } },
    });
    expect(entry.status(), await entry.text()).toBe(201);
    const id = ((await entry.json()) as { id: string }).id;

    const routed = await waitFor(async () => {
      const written = (await recordOf(api, workspaceId, appId, tableId, id))[route.id];
      return written === undefined || written === null || written === "" ? undefined : written;
    }, `a record of ${value} should have been routed`);

    // Exactly one arm ran: the other would have overwritten this with its own
    // wording, and a condition that matched everything would leave "team".
    expect(routed).toBe(expected);
  }
});

test("stop ends the run, so the steps after it do not happen", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const amount = await createField(api, workspaceId, appId, tableId, "number", "Amount");
  const marker = await createField(api, workspaceId, appId, tableId, "text", "Marker");

  const created = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/workflows`, {
    data: {
      name: "Guarded",
      enabled: true,
      trigger: { kind: "entryCreated", typeId: tableId },
      actions: [
        // The guard idiom: stop unless it is worth continuing. Spelled at
        // the leaf (`lte`) rather than as a negated tree, because the filter
        // language this shares with views has no NOT and inventing one here
        // would be a second reading of what a filter means.
        {
          kind: "stop",
          when: { match: "all", conditions: [{ fieldId: amount.id, op: "lte", value: 1000 }] },
          config: {},
        },
        { kind: "updateEntry", config: { data: { [marker.id]: "continued" } } },
      ],
    },
  });
  expect(created.status(), await created.text()).toBe(201);

  const markerOf = async (id: string) =>
    (await recordOf(api, workspaceId, appId, tableId, id))[marker.id];

  const stopped = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [amount.id]: 200 } },
  });
  const stoppedId = ((await stopped.json()) as { id: string }).id;
  const passed = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [amount.id]: 5000 } },
  });
  const passedId = ((await passed.json()) as { id: string }).id;

  await waitFor(
    async () => ((await markerOf(passedId)) === "continued" ? true : undefined),
    "the run that was not stopped should have reached the step after the guard",
  );
  // Asserted after the other run finished, so this is "did not happen" rather
  // than "has not happened yet".
  expect(await markerOf(stoppedId), "the guarded run should have stopped").toBeFalsy();
});
