import { expect, test } from "./fixtures";
import { createField, dataOf, entryPath, freshApp } from "./helpers";

/**
 * #472 — a formula reads a pinned date & time in its pin, as its cell shows
 * it, and an unpinned one in the workspace's zone (B132).
 *
 * The formula saw values, not fields, so a Paris-pinned opening time read in
 * a Vancouver workspace said the 4th at 23:30 beside a cell saying the 5th at
 * 08:30.
 */
/** 08:30 on 5 August in Paris; 23:30 on the 4th in Vancouver. */
const OPENS = "2026-08-05T06:30:00.000Z";
/** 19:30 on 4 August in Vancouver. */
const MEETING = "2026-08-05T02:30:00.000Z";

test("a formula reads a pinned date and time in its pin, and the rest in the workspace's zone", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const zoned = await api.patch(`/api/workspaces/${workspaceId}`, {
    data: { defaultZone: "America/Vancouver" },
  });
  expect(zoned.status(), await zoned.text()).toBe(200);

  const opens = await createField(api, workspaceId, appId, tableId, "datetime", "Opens", {
    zone: "Europe/Paris",
  });
  const meeting = await createField(api, workspaceId, appId, tableId, "datetime", "Meeting");
  const formula = (name: string, text: string) =>
    createField(api, workspaceId, appId, tableId, "calculation", name, { formula: text });
  const opensDay = await formula("Opens day", `day({{${opens.id}}})`);
  const opensHour = await formula("Opens hour", `hour({{${opens.id}}})`);
  const meetingDay = await formula("Meeting day", `day({{${meeting.id}}})`);
  const opensAt = await formula("Opens at", `timestamp({{${opens.id}}})`);

  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [opens.id]: OPENS, [meeting.id]: MEETING } },
  });
  expect(created.status(), await created.text()).toBe(201);
  const entry = (await created.json()) as { id: string; data: Record<string, unknown> };
  const stored = dataOf(entry);
  expect(stored[opensDay.id]).toBe(5);
  expect(stored[opensHour.id]).toBe(8);
  expect(stored[meetingDay.id]).toBe(4);
  // A moment is a moment: the pin changes how it reads, not when it is.
  expect(stored[opensAt.id]).toBe(Date.parse(OPENS) / 1000);

  // "Explain this value" explains the stored value, so it reads the pin too.
  const traced = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}/formula-trace`,
    { data: { formula: `hour({{${opens.id}}})`, entryId: entry.id } },
  );
  expect(traced.ok(), await traced.text()).toBeTruthy();
  expect(((await traced.json()) as { value: unknown }).value).toBe(8);
});
