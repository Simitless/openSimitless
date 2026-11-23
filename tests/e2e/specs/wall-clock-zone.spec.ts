import { expect, test } from "./fixtures";
import { createField, dataOf, entryPath, freshApp, oneEntryPath } from "./helpers";

/**
 * #391, B110's second rule — a wall clock with no zone of its own means the
 * writer's wall clock.
 *
 * `14:00` sent by an n8n flow, an AI agent or a spreadsheet means somebody's
 * 14:00, and before this the server read it as Greenwich's: a field filled
 * from Vancouver landed seven hours early. Now it is read in the zone the
 * request names, else the workspace's, else UTC, and a pinned field keeps its
 * own zone whoever writes to it. A moment that names its zone is left alone.
 */
const VANCOUVER = { "x-time-zone": "America/Vancouver" };
/** 14:00 on 4 August in Vancouver (PDT, UTC-7). */
const TWO_PM_VANCOUVER = "2026-08-04T21:00:00.000Z";

test("an API write's wall clock is read in the request's zone, then the workspace's", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const when = await createField(api, workspaceId, appId, tableId, "datetime", "When");
  const write = async (headers?: Record<string, string>) => {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [when.id]: "2026-08-04T14:00" } },
      headers,
    });
    expect(created.status(), await created.text()).toBe(201);
    return created.json() as Promise<{ id: string; data: Record<string, unknown> }>;
  };

  // The request says where it is.
  const fromVancouver = await write(VANCOUVER);
  expect(dataOf(fromVancouver)[when.id]).toBe(TWO_PM_VANCOUVER);

  // It does not, and neither does the workspace: UTC, as before.
  expect(dataOf(await write())[when.id]).toBe("2026-08-04T14:00:00.000Z");

  // It does not, and the workspace does.
  const zoned = await api.patch(`/api/workspaces/${workspaceId}`, {
    data: { defaultZone: "Asia/Kolkata" },
  });
  expect(zoned.status(), await zoned.text()).toBe(200);
  expect(dataOf(await write())[when.id]).toBe("2026-08-04T08:30:00.000Z");

  // An update is read the same way as a create.
  const updated = await api.patch(oneEntryPath(workspaceId, appId, tableId, fromVancouver.id), {
    data: { data: { [when.id]: "2026-08-04T15:00" } },
    headers: VANCOUVER,
  });
  expect(updated.ok(), await updated.text()).toBeTruthy();
  expect(dataOf(await updated.json())[when.id]).toBe("2026-08-04T22:00:00.000Z");
});

test("an imported file's wall clocks are read in the importer's zone, in either form", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const label = await createField(api, workspaceId, appId, tableId, "text", "Label");
  const when = await createField(api, workspaceId, appId, tableId, "datetime", "When");
  const paris = await createField(api, workspaceId, appId, tableId, "datetime", "Paris", {
    zone: "Europe/Paris",
  });
  const day = await createField(api, workspaceId, appId, tableId, "date", "Day");

  const imported = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/import`, {
    data: {
      typeId: tableId,
      columns: [label.id, when.id, paris.id, day.id],
      rows: [
        ["T form", "2026-08-04T14:00", "2026-08-04T14:00", "2026-08-04"],
        ["space form", "2026-08-04 14:00", "2026-08-04 14:00", "8/4/2026"],
        ["with an offset", "2026-08-04T14:00:00-07:00", "2026-08-04T12:00:00Z", "Aug 4, 2026"],
      ],
    },
    headers: VANCOUVER,
  });
  expect(imported.ok(), await imported.text()).toBeTruthy();
  expect(((await imported.json()) as { imported: number }).imported).toBe(3);

  const rows = (await (
    await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`)
  ).json()) as { data: Record<string, unknown> }[];
  expect(rows).toHaveLength(3);
  for (const row of rows) {
    const data = dataOf(row);
    const name = String(data[label.id]);
    expect(data[when.id], name).toBe(TWO_PM_VANCOUVER);
    // The pinned column is Paris's 14:00 whoever imports it.
    expect(data[paris.id], name).toBe("2026-08-04T12:00:00.000Z");
    expect(data[day.id], name).toBe("2026-08-04");
  }
});
