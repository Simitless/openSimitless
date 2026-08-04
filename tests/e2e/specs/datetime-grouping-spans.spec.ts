import { expect, test } from "@playwright/test";
import { createField, dataOf, entryPath, freshApp } from "./helpers";

/**
 * B35 P3 — the last two places a datetime was still read in UTC.
 *
 * Grouping a `datetime` grouped by the stored string, which is distinct per
 * millisecond: a hundred meetings gave a hundred buckets of one. And an event
 * span declared no comparison operators at all, because `data->>key` is the
 * JSON object's text and comparing that to a date is meaningless — so "what is
 * on Tuesday" could not be asked of the one kind that most obviously has an
 * answer.
 */

const PARIS = "Europe/Paris";
const NEW_YORK = "America/New_York";

function statsPath(workspaceId: string, appId: string, query: Record<string, string>): string {
  const search = new URLSearchParams(query);
  return `/api/workspaces/${workspaceId}/applications/${appId}/stats?${search}`;
}

test("a datetime groups into calendar days, in the asker's zone", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const when = await createField(api, workspaceId, appId, tableId, "datetime", "When");

  // Three instants on the same UTC day, one of them late enough that Paris
  // has already rolled over: 23:30Z is the 5th there, still the 4th in NY.
  for (const instant of [
    "2026-08-04T09:00:00.000Z",
    "2026-08-04T15:00:00.000Z",
    "2026-08-04T23:30:00.000Z",
  ]) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [when.id]: instant } },
    });
    expect(created.ok()).toBeTruthy();
  }

  const byDay = async (zone: string) => {
    const response = await api.get(
      statsPath(workspaceId, appId, { typeId: tableId, agg: "count", groupBy: when.id }),
      { headers: { "X-Time-Zone": zone } },
    );
    expect(response.ok()).toBeTruthy();
    const rows = (await response.json()) as { key: string; value: number }[];
    return Object.fromEntries(rows.map((row) => [row.key, row.value]));
  };

  // Three rows, not three buckets of one — that is the fix.
  expect(await byDay(NEW_YORK)).toEqual({ "2026-08-04": 3 });
  // The same three rows split across two days for a reader further east.
  expect(await byDay(PARIS)).toEqual({ "2026-08-04": 2, "2026-08-05": 1 });
});

test("a datetime can be grouped per month and per year", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const when = await createField(api, workspaceId, appId, tableId, "datetime", "When");
  for (const instant of [
    "2026-08-04T09:00:00.000Z",
    "2026-08-20T09:00:00.000Z",
    "2026-09-04T09:00:00.000Z",
  ]) {
    await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [when.id]: instant } },
    });
  }
  const grouped = async (unit: string) => {
    const response = await api.get(
      statsPath(workspaceId, appId, {
        typeId: tableId,
        agg: "count",
        groupBy: when.id,
        groupUnit: unit,
      }),
      { headers: { "X-Time-Zone": "UTC" } },
    );
    const rows = (await response.json()) as { key: string; value: number }[];
    return Object.fromEntries(rows.map((row) => [row.key, row.value]));
  };
  expect(await grouped("month")).toEqual({ "2026-08": 2, "2026-09": 1 });
  expect(await grouped("year")).toEqual({ "2026": 3 });
});

test("a dirty value falls into its own bucket instead of failing the request", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const when = await createField(api, workspaceId, appId, tableId, "datetime", "When");
  await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [when.id]: "2026-08-04T09:00:00.000Z" } },
  });
  // A row with no value at all: the cast must not see it.
  await api.post(entryPath(workspaceId, appId), { data: { typeId: tableId, data: {} } });

  const response = await api.get(
    statsPath(workspaceId, appId, { typeId: tableId, agg: "count", groupBy: when.id }),
    { headers: { "X-Time-Zone": "UTC" } },
  );
  // A bare ::timestamptz would have made this a 500.
  expect(response.ok()).toBeTruthy();
  const rows = (await response.json()) as { key: string; value: number }[];
  expect(Object.fromEntries(rows.map((row) => [row.key, row.value]))).toEqual({
    "2026-08-04": 1,
    "—": 1,
  });
});

test("an event span is filtered by overlap, so a long one counts on every day it covers", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const span = await createField(api, workspaceId, appId, tableId, "startend", "Runs");

  const events: [string, string, string][] = [
    // A three-day workshop running Monday through Wednesday.
    ["workshop", "2026-08-03T08:00:00.000Z", "2026-08-05T17:00:00.000Z"],
    ["tuesday", "2026-08-04T09:00:00.000Z", "2026-08-04T10:00:00.000Z"],
    ["monday", "2026-08-03T09:00:00.000Z", "2026-08-03T10:00:00.000Z"],
    ["friday", "2026-08-07T09:00:00.000Z", "2026-08-07T10:00:00.000Z"],
  ];
  for (const [label, start, end] of events) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [name.id]: label, [span.id]: { start, end } } },
    });
    expect(created.ok(), label).toBeTruthy();
  }

  const namesWhere = async (op: string, value: unknown) => {
    const filters = JSON.stringify([{ fieldId: span.id, op, value }]);
    // `resolve=refs` is what returns the enriched {entries, …} shape; without
    // it the route answers with the bare array it has always answered with.
    const response = await api.get(
      `${entryPath(workspaceId, appId)}?typeId=${tableId}&resolve=refs&filters=${encodeURIComponent(filters)}`,
      { headers: { "X-Time-Zone": "UTC" } },
    );
    expect(response.ok(), await response.text()).toBeTruthy();
    const body = (await response.json()) as {
      entries: { data: Record<string, unknown> }[];
    };
    // `dataOf` unwraps the M62 Cell shape ({kind, value}) the wire carries.
    return body.entries.map((entry) => dataOf(entry)[name.id] as string).sort();
  };

  // The workshop is on Tuesday even though it began on Monday. Filtering by
  // the span's start alone would have dropped it, which is the reason overlap
  // is the semantics rather than a convenience.
  expect(await namesWhere("eq", "2026-08-04")).toEqual(["tuesday", "workshop"]);
  // "after the 4th" — the whole span has to have moved past it.
  expect(await namesWhere("gt", "2026-08-04")).toEqual(["friday"]);
  // "before the 4th" — it has to have finished.
  expect(await namesWhere("lt", "2026-08-04")).toEqual(["monday"]);
  expect(await namesWhere("between", ["2026-08-06", "2026-08-08"])).toEqual(["friday"]);
});

test("a span filtered by something that is not a date is refused, not answered oddly", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const span = await createField(api, workspaceId, appId, tableId, "startend", "Runs");
  const filters = JSON.stringify([{ fieldId: span.id, op: "gt", value: "urgent" }]);
  const response = await api.get(
    `${entryPath(workspaceId, appId)}?typeId=${tableId}&filters=${encodeURIComponent(filters)}`,
  );
  // The old generic branch built `data->>key > 'urgent'` against the JSON
  // object's text and returned whatever sorted above it — a filter that looks
  // like it works.
  expect(response.status()).toBe(400);
  expect(await response.text()).toContain("event span");
});
