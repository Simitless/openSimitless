import { expect, test } from "./fixtures";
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
            config: { typeId: log.id, data: { [note.id]: `created: {{${name.id}}}` } },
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
    "generateSeries",
    "sendEmail",
    "stop",
    "updateEntry",
    "webhook",
  ]);
  const webhook = actions.find((action) => action.kind === "webhook")!;
  expect(webhook.label).toBe("Call a webhook");
  expect(webhook.configFields).toEqual([{ key: "url", label: "URL", kind: "url", required: true }]);
});

/**
 * B43 — generateSeries: one record fans out into a dated, exactly-divided
 * schedule. The assertions are the two ways a schedule lies (see series.ts):
 * month steps drifting past short months, and per-line rounding losing a
 * cent — plus the attachment being real (the lines are the loan's children,
 * not orphans that merely mention it).
 */
test("generateSeries builds instalments under the loan: clamped dates, exact split", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const amount = await createField(api, workspaceId, appId, tableId, "number", "Amount");
  const firstDue = await createField(api, workspaceId, appId, tableId, "date", "First due");
  const instalments = await createField(api, workspaceId, appId, tableId, "object", "Instalments");
  const due = await createField(api, workspaceId, appId, instalments.id, "date", "Due");
  const share = await createField(api, workspaceId, appId, instalments.id, "number", "Share");
  const label = await createField(api, workspaceId, appId, instalments.id, "text", "Label");

  const workflow = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/workflows`,
    {
      data: {
        name: "Schedule instalments",
        enabled: true,
        trigger: { kind: "entryCreated", typeId: tableId },
        actions: [
          {
            kind: "generateSeries",
            config: {
              typeId: instalments.id,
              count: "3",
              start: `{{${firstDue.id}}}`,
              step: "month",
              dateFieldId: due.id,
              amountFieldId: share.id,
              total: "100.00",
              attach: "yes",
              data: { [label.id]: "Instalment {{n}} of {{seriesDate}}" },
            },
          },
        ],
      },
    },
  );
  expect(workflow.status(), await workflow.text()).toBe(201);

  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [amount.id]: 100, [firstDue.id]: "2026-01-31" } },
  });
  expect(created.status(), await created.text()).toBe(201);
  const loanId = ((await created.json()) as { id: string }).id;

  // parentId in the query IS the attachment assertion: only real children of
  // the loan come back here.
  const lines = await waitFor(async () => {
    const rows = (await (
      await api.get(`${entryPath(workspaceId, appId)}?typeId=${instalments.id}&parentId=${loanId}`)
    ).json()) as { data: Record<string, unknown> }[];
    return rows.length === 3 ? rows : undefined;
  }, "the workflow should have written three instalments under the loan");

  const byDate = lines
    .map((row) => dataOf(row))
    .sort((a, b) => String(a[due.id]).localeCompare(String(b[due.id])));
  // Jan 31 steps to Feb 28 and back to Mar 31 — anchored, clamped, no drift.
  expect(byDate.map((row) => row[due.id])).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]);
  // 100.00 over three: the extra cent goes to the first line, and the three
  // sum back to the total exactly.
  expect(byDate.map((row) => row[share.id])).toEqual([33.34, 33.33, 33.33]);
  expect(byDate[0]?.[label.id]).toBe("Instalment 1 of 2026-01-31");
  expect(byDate[2]?.[label.id]).toBe("Instalment 3 of 2026-03-31");
});

test("generateSeries refuses a foreign sub-table and an oversized count, leaving no rows", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");

  const other = await createTable(api, workspaceId, appId, "Other");
  const otherLines = await createField(api, workspaceId, appId, other.id, "object", "Lines");
  const otherNote = await createField(api, workspaceId, appId, otherLines.id, "text", "Note");

  const marker = await createTable(api, workspaceId, appId, "Marker");
  const markerNote = await createField(api, workspaceId, appId, marker.id, "text", "Note");

  const workflow = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/workflows`,
    {
      data: {
        name: "Bad series",
        enabled: true,
        trigger: { kind: "entryCreated", typeId: tableId },
        actions: [
          // Attaching into a sub-table of a DIFFERENT table: the capability is
          // "under the triggering record", so this must refuse.
          {
            kind: "generateSeries",
            config: {
              typeId: otherLines.id,
              count: "2",
              attach: "yes",
              data: { [otherNote.id]: "must not land" },
            },
          },
          // Beyond the cap: refused whole, not clamped to a smaller schedule.
          {
            kind: "generateSeries",
            config: { typeId: marker.id, count: "500", data: { [markerNote.id]: "x" } },
          },
          // A failing action warns and the workflow continues — this marker
          // landing is how the test knows both refusals already happened.
          { kind: "createEntry", config: { typeId: marker.id, data: { [markerNote.id]: "done" } } },
        ],
      },
    },
  );
  expect(workflow.status(), await workflow.text()).toBe(201);

  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [name.id]: "trigger" } },
  });
  expect(created.status(), await created.text()).toBe(201);

  await waitFor(async () => {
    const rows = (await (
      await api.get(`${entryPath(workspaceId, appId)}?typeId=${marker.id}`)
    ).json()) as { data: Record<string, unknown> }[];
    return rows.some((row) => dataOf(row)[markerNote.id] === "done") ? rows : undefined;
  }, "the marker action should have run after the refused series");

  const foreign = (await (
    await api.get(`${entryPath(workspaceId, appId)}?typeId=${otherLines.id}`)
  ).json()) as unknown[];
  expect(foreign, "nothing may land in another table's sub-table").toHaveLength(0);
  const markers = (await (
    await api.get(`${entryPath(workspaceId, appId)}?typeId=${marker.id}`)
  ).json()) as { data: Record<string, unknown> }[];
  expect(
    markers.filter((row) => dataOf(row)[markerNote.id] === "x"),
    "an oversized count is refused whole, never clamped",
  ).toHaveLength(0);
});

test("a date & time or a period in a note is written as it reads, a copied one as it is (#403)", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  // Nobody is watching a workflow run, so its text is on the workspace's clock.
  const zoned = await api.patch(`/api/workspaces/${workspaceId}`, {
    data: { defaultZone: "America/Vancouver" },
  });
  expect(zoned.status(), await zoned.text()).toBe(200);
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const when = await createField(api, workspaceId, appId, tableId, "datetime", "When");
  const span = await createField(api, workspaceId, appId, tableId, "startend", "Span");

  const log = await createTable(api, workspaceId, appId, "Run log");
  const note = await createField(api, workspaceId, appId, log.id, "text", "Note");
  const copied = await createField(api, workspaceId, appId, log.id, "datetime", "Copied");

  const workflow = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/workflows`,
    {
      data: {
        name: "Log the booking",
        enabled: true,
        trigger: { kind: "entryCreated", typeId: tableId },
        actions: [
          {
            kind: "createEntry",
            config: {
              typeId: log.id,
              data: {
                [note.id]: `{{${name.id}}} starts {{${when.id}}}, booked {{${span.id}}}`,
                // A whole-value placeholder is the stored value, not its text.
                [copied.id]: `{{${when.id}}}`,
              },
            },
          },
        ],
      },
    },
  );
  expect(workflow.status(), await workflow.text()).toBe(201);

  const created = await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: tableId,
      data: {
        [name.id]: "Ada",
        [when.id]: "2026-08-05T02:30:00.000Z",
        [span.id]: { start: "2026-08-05T02:00:00.000Z", end: "2026-08-05T03:00:00.000Z" },
      },
    },
  });
  expect(created.status(), await created.text()).toBe(201);

  const row = await waitFor(async () => {
    const rows = (await (
      await api.get(`${entryPath(workspaceId, appId)}?typeId=${log.id}`)
    ).json()) as { data: Record<string, unknown> }[];
    return rows[0];
  }, "the workflow never wrote its log row");
  const data = dataOf(row);
  // It used to say "starts 2026-08-05T02:30:00.000Z, booked [object Object]".
  expect(data[note.id]).toBe(
    "Ada starts 2026-08-04 19:30 -07:00, booked 2026-08-04 19:00 -07:00 → 2026-08-04 20:00 -07:00",
  );
  expect(data[copied.id]).toBe("2026-08-05T02:30:00.000Z");
});
