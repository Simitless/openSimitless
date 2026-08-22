import { expect, test } from "@playwright/test";
import { createField, dataOf, entryPath, freshApp, oneEntryPath, proveStepUp } from "./helpers";

/**
 * B35 — a `datetime` is an instant, and the zone is a display concern.
 *
 * The bug this closes is quiet: the platform stored the wall clock somebody
 * typed, so two collaborators in different countries saw the same digits and
 * meant different moments, and nothing anywhere said which moment was meant.
 * These cases pin down the three claims that fix it — writes land as instants,
 * a pinned field reads in its own zone rather than the reader's, and the kinds
 * that have no zone are left alone.
 */

const PARIS = "Europe/Paris";
const NEW_YORK = "America/New_York";
/** 2026-08-04 12:00 UTC — 14:00 in Paris, 08:00 in New York. */
const INSTANT = "2026-08-04T12:00:00.000Z";

test("a naive datetime written through the API is stored as an instant", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const when = await createField(api, workspaceId, appId, tableId, "datetime", "When");

  // An API client written against the old shape keeps working: `normalize`
  // converts rather than the write being refused.
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [when.id]: "2026-08-04T12:00" } },
  });
  expect(created.ok()).toBeTruthy();
  // With no zone pinned the server reads it as UTC — never as the server's own
  // zone, which is a deployment accident rather than anybody's intent.
  expect(dataOf(await created.json())[when.id]).toBe(INSTANT);
});

test("a pinned field interprets and renders in its own zone, not the reader's", async () => {
  const { api, password, workspaceId, appId, tableId } = await freshApp();
  const parisField = await createField(api, workspaceId, appId, tableId, "datetime", "Paris", {
    zone: PARIS,
  });
  const newYorkField = await createField(api, workspaceId, appId, tableId, "datetime", "New York", {
    zone: NEW_YORK,
  });

  // 14:00 in Paris and 08:00 in New York are the SAME moment. Both columns
  // must land on one stored instant — that is the whole claim.
  const created = await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: tableId,
      data: { [parisField.id]: "2026-08-04T14:00", [newYorkField.id]: "2026-08-04T08:00" },
    },
  });
  expect(created.ok()).toBeTruthy();
  const stored = dataOf(await created.json());
  expect(stored[parisField.id]).toBe(INSTANT);
  expect(stored[newYorkField.id]).toBe(INSTANT);

  // And on the way back out the one instant reads as two different wall
  // clocks, each labelled with the offset that makes it unambiguous.
  await proveStepUp(api, password); // B57: exports are behind the step-up gate
  const csv = await api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/export?typeId=${tableId}&format=csv`,
  );
  expect(csv.ok()).toBeTruthy();
  const body = await csv.text();
  expect(body).toContain("2026-08-04 14:00 +02:00");
  expect(body).toContain("2026-08-04 08:00 -04:00");
});

test("the offset follows the season, not the zone", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const when = await createField(api, workspaceId, appId, tableId, "datetime", "When", {
    zone: PARIS,
  });

  // Paris is +02:00 in August and +01:00 in January. A stored fixed offset —
  // or a wall clock — gets one of these two wrong, whichever it was written in.
  const summer = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [when.id]: "2026-08-04T14:00" } },
  });
  const winter = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [when.id]: "2026-01-04T14:00" } },
  });
  expect(dataOf(await summer.json())[when.id]).toBe(INSTANT);
  expect(dataOf(await winter.json())[when.id]).toBe("2026-01-04T13:00:00.000Z");
});

test("a write that already carries an instant is stored unchanged", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  // Pinned to a zone the value is deliberately not in: the instant names the
  // moment itself, so the pin has nothing to add to it.
  const when = await createField(api, workspaceId, appId, tableId, "datetime", "When", {
    zone: "Asia/Kolkata",
  });
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [when.id]: INSTANT } },
  });
  expect(dataOf(await created.json())[when.id]).toBe(INSTANT);
});

test("date and time keep their digits — no zone shifts them", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const day = await createField(api, workspaceId, appId, tableId, "date", "Day");
  const clock = await createField(api, workspaceId, appId, tableId, "time", "Clock");

  // A date west of UTC is where the legacy off-by-one lived: parsed as UTC
  // midnight and rendered locally, 2020-01-05 became the 4th.
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [day.id]: "2020-01-05", [clock.id]: "09:30" } },
  });
  const stored = dataOf(await created.json());
  expect(stored[day.id]).toBe("2020-01-05");
  expect(stored[clock.id]).toBe("09:30");
});

test("both halves of an event span become instants", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const span = await createField(api, workspaceId, appId, tableId, "startend", "Meeting", {
    zone: PARIS,
  });
  const created = await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: tableId,
      data: { [span.id]: { start: "2026-08-04T14:00", end: "2026-08-04T15:00" } },
    },
  });
  expect(created.ok()).toBeTruthy();
  expect(dataOf(await created.json())[span.id]).toEqual({
    start: INSTANT,
    end: "2026-08-04T13:00:00.000Z",
  });
});

test("an updated datetime round-trips without drifting", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const when = await createField(api, workspaceId, appId, tableId, "datetime", "When", {
    zone: PARIS,
  });
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [when.id]: INSTANT } },
  });
  const entryId = (await created.json()).id as string;

  // Saving a record without touching the date must not move it. This is the
  // failure a wall-clock-in / instant-out mismatch produces: the value slides
  // by the offset every time the form is opened and saved.
  for (let round = 0; round < 3; round++) {
    const updated = await api.patch(oneEntryPath(workspaceId, appId, tableId, entryId), {
      data: { data: { [when.id]: INSTANT } },
    });
    expect(updated.ok()).toBeTruthy();
    expect(dataOf(await updated.json())[when.id]).toBe(INSTANT);
  }
});
