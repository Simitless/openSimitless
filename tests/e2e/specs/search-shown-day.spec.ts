import { expect, test } from "./fixtures";
import { createField, dataOf, entryPath, freshApp } from "./helpers";

/**
 * #402 — searching a table for the day a record shows finds it.
 *
 * Search matched the stored text, and a date & time is stored as its UTC
 * instant. A stand-up at 19:30 on 4 August in Vancouver is
 * `2026-08-05T02:30:00.000Z`: searching for `2026-08-04`, the day its cell
 * shows, found nothing.
 */
const VANCOUVER = { "x-time-zone": "America/Vancouver" };

test("a day typed into search finds what shows that day, in the asker's zone", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");
  const when = await createField(api, workspaceId, appId, tableId, "datetime", "When");
  const span = await createField(api, workspaceId, appId, tableId, "startend", "Workshop");
  for (const data of [
    { [title.id]: "Stand-up", [when.id]: "2026-08-05T02:30:00.000Z" }, // 19:30 on the 4th there
    {
      [title.id]: "Workshop",
      // 09:00 on the 3rd to 17:00 on the 4th, Vancouver: it is on the 4th too.
      [span.id]: { start: "2026-08-03T16:00:00.000Z", end: "2026-08-05T00:00:00.000Z" },
    },
    { [title.id]: "Planning", [when.id]: "2026-08-06T18:00:00.000Z" },
    { [title.id]: "Note", [when.id]: "2026-08-10T18:00:00.000Z" },
  ]) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data },
    });
    expect(created.status(), await created.text()).toBe(201);
  }
  // A date written into text is found by its text, as before.
  const noted = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [title.id]: "Due 2026-08-04" } },
  });
  expect(noted.status(), await noted.text()).toBe(201);

  const found = async (q: string, headers?: Record<string, string>) => {
    const listed = await api.get(
      `${entryPath(workspaceId, appId)}?typeId=${tableId}&q=${encodeURIComponent(q)}`,
      { headers },
    );
    expect(listed.ok(), await listed.text()).toBeTruthy();
    const rows = (await listed.json()) as { data: Record<string, unknown> }[];
    return rows.map((row) => String(dataOf(row)[title.id])).sort();
  };

  // The day the stand-up's cell shows in Vancouver; the workshop runs across it.
  expect(await found("2026-08-04", VANCOUVER)).toEqual(["Due 2026-08-04", "Stand-up", "Workshop"]);
  // Asked from nowhere in particular, the 4th is UTC's: the stand-up is the 5th there.
  expect(await found("2026-08-04")).toEqual(["Due 2026-08-04", "Workshop"]);
  // Words are still words.
  expect(await found("planning", VANCOUVER)).toEqual(["Planning"]);
});
