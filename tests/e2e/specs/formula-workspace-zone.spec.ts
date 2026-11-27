import { expect, test } from "./fixtures";
import { createField, dataOf, entryPath, freshApp, oneEntryPath } from "./helpers";

/**
 * #397 — a formula reads a date & time in the workspace's zone, so it agrees
 * with the cell beside it, and the answer it stores does not depend on who
 * saved the record.
 *
 * It read UTC. A meeting at 19:30 on 4 August in a Vancouver workspace is
 * stored as 02:30Z on the 5th, and `day()` of it said 5.
 */
/** 19:30 on 4 August in Vancouver; already the 5th in Greenwich and in Tokyo. */
const MEETING = "2026-08-05T02:30:00.000Z";

test("a formula's dates are the workspace's, on create, on recalculation and in the trace", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const zoned = await api.patch(`/api/workspaces/${workspaceId}`, {
    data: { defaultZone: "America/Vancouver" },
  });
  expect(zoned.status(), await zoned.text()).toBe(200);

  const when = await createField(api, workspaceId, appId, tableId, "datetime", "When");
  const day = await createField(api, workspaceId, appId, tableId, "calculation", "Day", {
    formula: `day({{${when.id}}})`,
  });
  const hour = await createField(api, workspaceId, appId, tableId, "calculation", "Hour", {
    formula: `hour({{${when.id}}})`,
  });

  // Written from Tokyo, where it is already the 5th: the workspace decides.
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [when.id]: MEETING } },
    headers: { "x-time-zone": "Asia/Tokyo" },
  });
  expect(created.status(), await created.text()).toBe(201);
  const entry = (await created.json()) as { id: string; data: Record<string, unknown> };
  expect(dataOf(entry)[day.id]).toBe(4);
  expect(dataOf(entry)[hour.id]).toBe(19);

  // "Explain this value" explains the value stored, so it answers the same.
  const traced = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}/formula-trace`,
    { data: { formula: `hour({{${when.id}}})`, entryId: entry.id } },
  );
  expect(traced.ok(), await traced.text()).toBeTruthy();
  expect(((await traced.json()) as { value: unknown }).value).toBe(19);

  // A workspace that moves to UTC recalculates in UTC: the 5th, at two.
  await api.patch(`/api/workspaces/${workspaceId}`, { data: { defaultZone: "UTC" } });
  const recalculated = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}/recalculate`,
    { data: {} },
  );
  expect(recalculated.ok(), await recalculated.text()).toBeTruthy();
  const after = (await (
    await api.get(oneEntryPath(workspaceId, appId, tableId, entry.id))
  ).json()) as {
    entry: { data: Record<string, unknown> };
  };
  expect(dataOf(after.entry)[day.id]).toBe(5);
  expect(dataOf(after.entry)[hour.id]).toBe(2);
});
