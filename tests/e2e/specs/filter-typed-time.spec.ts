import { expect, test } from "./fixtures";
import { createField, dataOf, entryPath, freshApp } from "./helpers";

/**
 * #404 — a time typed into a filter on a date & time is the asker's time.
 *
 * A day already was (B35 P2). A time was compared as text with the stored UTC
 * value, so "after midnight on the 5th", asked from Vancouver, returned a
 * meeting held at half past seven on the evening of the 4th: the record is
 * 02:30Z, and "02:30" sorts after "00:00".
 */
const VANCOUVER = { "x-time-zone": "America/Vancouver" };

test("a filter's typed time is read in the zone of whoever asks", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");
  const when = await createField(api, workspaceId, appId, tableId, "datetime", "When");
  for (const [name, instant] of [
    ["Stand-up", "2026-08-05T02:30:00.000Z"], // 19:30 on the 4th in Vancouver
    ["Planning", "2026-08-05T18:00:00.000Z"], // 11:00 on the 5th
  ] as const) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [title.id]: name, [when.id]: instant } },
    });
    expect(created.status(), await created.text()).toBe(201);
  }

  const titlesWhere = async (op: string, value: unknown, headers?: Record<string, string>) => {
    const filters = JSON.stringify([{ fieldId: when.id, op, value }]);
    const listed = await api.get(
      `${entryPath(workspaceId, appId)}?typeId=${tableId}&filters=${encodeURIComponent(filters)}`,
      { headers },
    );
    expect(listed.ok(), await listed.text()).toBeTruthy();
    const rows = (await listed.json()) as { data: Record<string, unknown> }[];
    return rows.map((row) => String(dataOf(row)[title.id])).sort();
  };

  // After midnight on the 5th, Vancouver's midnight: the stand-up was before it.
  expect(await titlesWhere("gt", "2026-08-05T00:00", VANCOUVER)).toEqual(["Planning"]);
  // The same words from nobody in particular are UTC's midnight, as before.
  expect(await titlesWhere("gt", "2026-08-05T00:00")).toEqual(["Planning", "Stand-up"]);
  // The evening of the 4th, typed with a space, as people type it.
  expect(await titlesWhere("between", ["2026-08-04 19:00", "2026-08-04 20:00"], VANCOUVER)).toEqual(
    ["Stand-up"],
  );
  // A time that names its zone is that moment, whoever asks.
  expect(await titlesWhere("lt", "2026-08-05T00:00:00-07:00")).toEqual(["Stand-up"]);
  expect(await titlesWhere("eq", "2026-08-04T19:30:00-07:00")).toEqual(["Stand-up"]);
});
