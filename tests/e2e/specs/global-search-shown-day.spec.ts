import type { APIRequestContext } from "@playwright/test";
import { expect, test } from "./fixtures";
import { addMember, createField, entryPath, freshApp } from "./helpers";

/**
 * #474 — a day typed into the workspace-wide search finds what shows that day
 * in the asker's zone, as a table's own search does (B139), and never through
 * a field the asker cannot read.
 *
 * The global search matched only the stored text, so a stand-up at 19:30 on
 * 4 August in Vancouver (`2026-08-05T02:30:00.000Z`) was not found by
 * `2026-08-04`.
 */
const VANCOUVER = { "x-time-zone": "America/Vancouver" };
const STAND_UP = "2026-08-05T02:30:00.000Z"; // 19:30 on the 4th in Vancouver

test("a day typed into the global search finds what shows that day, and nothing hidden", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");
  const when = await createField(api, workspaceId, appId, tableId, "datetime", "When");
  const secret = await createField(api, workspaceId, appId, tableId, "datetime", "Secret", {
    acl: { read: "admin" },
  });
  const make = async (data: Record<string, unknown>) => {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data },
    });
    expect(created.status(), await created.text()).toBe(201);
    return ((await created.json()) as { id: string }).id;
  };
  const standUp = await make({ [title.id]: "Stand-up", [when.id]: STAND_UP });
  // Its only date is in a field members cannot read.
  const covert = await make({ [title.id]: "Covert", [secret.id]: STAND_UP });
  const other = await make({ [title.id]: "Planning", [when.id]: "2026-08-06T18:00:00.000Z" });
  const ours = new Set([standUp, covert, other]);

  const found = async (who: APIRequestContext, q: string, headers?: Record<string, string>) => {
    const response = await who.get(`/api/search?q=${encodeURIComponent(q)}`, { headers });
    expect(response.ok(), await response.text()).toBeTruthy();
    const { hits } = (await response.json()) as { hits: { entryId?: string }[] };
    return hits
      .map((hit) => hit.entryId)
      .filter((id): id is string => id !== undefined && ours.has(id))
      .sort();
  };

  // The owner reads every field: both records shown on the 4th in Vancouver.
  expect(await found(api, "2026-08-04", VANCOUVER)).toEqual([covert, standUp].sort());
  // In UTC the 4th holds neither: the stand-up is on the 5th there.
  expect(await found(api, "2026-08-04")).toEqual([]);

  // A member cannot read Secret, so the record dated only by it is not found.
  const member = await addMember(api, workspaceId, "member");
  expect(await found(member.api, "2026-08-04", VANCOUVER)).toEqual([standUp]);

  // Words are still words.
  expect(await found(api, "planning", VANCOUVER)).toEqual([other]);
});
