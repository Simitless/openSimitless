import { expect, test } from "@playwright/test";
import { createField, entryPath, freshApp } from "./helpers";

/**
 * B31 — graph x/y series mechanics (legacy graphs, re-read from source):
 * raw multi-series points against one x field, per-widget filters, and
 * sort/limit on the grouped mode. All through GET /stats.
 */

const statsPath = (workspaceId: string, appId: string) =>
  `/api/workspaces/${workspaceId}/applications/${appId}/stats`;

test("x/y series: raw points per y field, x-ascending, empties dropped", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const day = await createField(api, workspaceId, appId, tableId, "number", "Day");
  const sales = await createField(api, workspaceId, appId, tableId, "number", "Sales");
  const costs = await createField(api, workspaceId, appId, tableId, "number", "Costs");

  // Out of order on purpose — the endpoint promises x-ascending points.
  const rows = [
    { [day.id]: 3, [sales.id]: 30, [costs.id]: 13 },
    { [day.id]: 1, [sales.id]: 10, [costs.id]: 11 },
    { [day.id]: 2, [sales.id]: 20 }, // no cost: dropped from THAT series only
  ];
  for (const data of rows) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data },
    });
    expect(created.status()).toBe(201);
  }

  const response = await api.get(
    `${statsPath(workspaceId, appId)}?typeId=${tableId}&x=${day.id}&y=${encodeURIComponent(
      JSON.stringify([sales.id, costs.id]),
    )}`,
  );
  expect(response.ok(), await response.text()).toBeTruthy();
  const body = (await response.json()) as {
    xKind: string;
    series: { label: string; points: [number, number][] }[];
  };
  expect(body.xKind).toBe("number");
  expect(body.series.map((one) => one.label)).toEqual(["Sales", "Costs"]);
  expect(body.series[0]!.points).toEqual([
    [1, 10],
    [2, 20],
    [3, 30],
  ]);
  // The row with no cost value vanishes from the costs series alone.
  expect(body.series[1]!.points).toEqual([
    [1, 11],
    [3, 13],
  ]);
});

test("x/y series: caps, kind checks and filters are enforced server-side", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const day = await createField(api, workspaceId, appId, tableId, "number", "Day");
  const sales = await createField(api, workspaceId, appId, tableId, "number", "Sales");
  const label = await createField(api, workspaceId, appId, tableId, "text", "Label");

  for (const data of [
    { [day.id]: 1, [sales.id]: 10, [label.id]: "keep" },
    { [day.id]: 2, [sales.id]: 20, [label.id]: "skip" },
  ]) {
    await api.post(entryPath(workspaceId, appId), { data: { typeId: tableId, data } });
  }

  // Eleven series: refused (legacy only hid the add button; the cap is real now).
  const eleven = await api.get(
    `${statsPath(workspaceId, appId)}?typeId=${tableId}&x=${day.id}&y=${encodeURIComponent(
      JSON.stringify(Array.from({ length: 11 }, () => sales.id)),
    )}`,
  );
  expect(eleven.status()).toBe(400);

  // A text field on y: refused with the field's name in the message.
  const textY = await api.get(
    `${statsPath(workspaceId, appId)}?typeId=${tableId}&x=${day.id}&y=${encodeURIComponent(
      JSON.stringify([label.id]),
    )}`,
  );
  expect(textY.status()).toBe(400);
  expect(((await textY.json()) as { error: string }).error).toContain("Label");

  // A per-widget filter scopes the points.
  const filtered = await api.get(
    `${statsPath(workspaceId, appId)}?typeId=${tableId}&x=${day.id}&y=${encodeURIComponent(
      JSON.stringify([sales.id]),
    )}&filters=${encodeURIComponent(JSON.stringify([{ fieldId: label.id, op: "eq", value: "keep" }]))}`,
  );
  expect(filtered.ok()).toBeTruthy();
  const body = (await filtered.json()) as { series: { points: [number, number][] }[] };
  expect(body.series[0]!.points).toEqual([[1, 10]]);
});

test("grouped mode: filters, sort by key, and limit", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const status = await createField(api, workspaceId, appId, tableId, "text", "Status");
  const amount = await createField(api, workspaceId, appId, tableId, "number", "Amount");

  for (const [statusValue, amountValue] of [
    ["a", 1],
    ["a", 2],
    ["b", 10],
    ["c", 100],
  ] as const) {
    await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [status.id]: statusValue, [amount.id]: amountValue } },
    });
  }

  // Sort by key ascending, capped at 2 buckets.
  const byKey = await api.get(
    `${statsPath(workspaceId, appId)}?typeId=${tableId}&agg=sum&fieldId=${amount.id}&groupBy=${status.id}&sort=key&dir=asc&limit=2`,
  );
  expect(byKey.ok()).toBeTruthy();
  expect((await byKey.json()) as unknown).toEqual([
    { key: "a", value: 3 },
    { key: "b", value: 10 },
  ]);

  // A filter narrows the aggregation itself.
  const filtered = await api.get(
    `${statsPath(workspaceId, appId)}?typeId=${tableId}&agg=count&groupBy=${status.id}&filters=${encodeURIComponent(
      JSON.stringify([{ fieldId: amount.id, op: "gt", value: 5 }]),
    )}`,
  );
  expect(filtered.ok()).toBeTruthy();
  const rows = (await filtered.json()) as { key: string; value: number }[];
  expect(rows.sort((a, b) => a.key.localeCompare(b.key))).toEqual([
    { key: "b", value: 1 },
    { key: "c", value: 1 },
  ]);
});

/**
 * M40 P2 — two-field grouping: `{key, key2, value}` cells for the heatmap
 * and sankey types. Key-ordered on both axes regardless of sort/dir, which
 * the endpoint deliberately ignores in this mode: a grid's axes have one
 * honest order, and "largest first" would shuffle both per cell.
 */
test("two-field grouping: cells come back key-ordered, and sort is ignored", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const status = await createField(api, workspaceId, appId, tableId, "text", "Status");
  const channel = await createField(api, workspaceId, appId, tableId, "text", "Channel");
  const amount = await createField(api, workspaceId, appId, tableId, "number", "Amount");

  for (const [statusValue, channelValue, amountValue] of [
    ["won", "web", 5],
    ["won", "web", 3],
    ["lost", "web", 1],
    ["won", "referral", 10],
  ] as const) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: {
        typeId: tableId,
        data: { [status.id]: statusValue, [channel.id]: channelValue, [amount.id]: amountValue },
      },
    });
    expect(created.status()).toBe(201);
  }

  // sort=value is sent and must change nothing — the axes stay key-ordered.
  const response = await api.get(
    `${statsPath(workspaceId, appId)}?typeId=${tableId}&agg=sum&fieldId=${amount.id}` +
      `&groupBy=${status.id}&groupBy2=${channel.id}&sort=value&dir=desc`,
  );
  expect(response.ok(), await response.text()).toBeTruthy();
  expect((await response.json()) as unknown).toEqual([
    { key: "lost", key2: "web", value: 1 },
    { key: "won", key2: "referral", value: 10 },
    { key: "won", key2: "web", value: 8 },
  ]);

  // A record missing either dimension lands in the '—' bucket, not nowhere:
  // dropping it would make the heatmap's total disagree with the table's.
  const blank = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [status.id]: "won", [amount.id]: 2 } },
  });
  expect(blank.status()).toBe(201);
  const withBlank = await api.get(
    `${statsPath(workspaceId, appId)}?typeId=${tableId}&agg=count` +
      `&groupBy=${status.id}&groupBy2=${channel.id}`,
  );
  const rows = (await withBlank.json()) as { key: string; key2: string; value: number }[];
  expect(rows.find((row) => row.key === "won" && row.key2 === "—")?.value).toBe(1);
});
