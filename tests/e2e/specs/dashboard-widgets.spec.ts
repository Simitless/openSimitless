import { type Browser, expect, test } from "@playwright/test";
import { createField, entryPath, freshApp } from "./helpers";

/**
 * M44 Phase 2: `WidgetPlugin`. Dashboards had no e2e coverage at all before
 * this — the whole feature (stat/graph widgets, the aggregation endpoint,
 * the add/delete editor) was exercised by nothing outside manual testing.
 * That gap is why this exists, not just the refactor.
 *
 * `stat` and `graph` are now client plugins rather than a hard-coded
 * `kind === "stat" ? … : …` — asserted in a browser because the plugin
 * boundary (registry lookup, `WidgetPlugin.Widget`, the shared `stats`
 * capability) is UI wiring nothing else touches.
 */
async function openDashboards(
  browser: Browser,
  api: Parameters<typeof createField>[0],
  url: string,
) {
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(url);
  return { context, page };
}

test("a stat widget aggregates the table it's scoped to, through the plugin", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const amount = await createField(api, workspaceId, appId, tableId, "number", "Amount");

  for (const value of [10, 20, 30]) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [amount.id]: value } },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
  }

  const { context, page } = await openDashboards(
    browser,
    api,
    `/w/${workspaceId}/a/${appId}/dashboards`,
  );

  await page.getByPlaceholder("New dashboard").fill("Sales");
  await page.getByRole("button", { name: "Create" }).click();
  await expect(page.getByRole("button", { name: "Sales" })).toBeVisible();

  // "stat" is the default kind and this app has one table, so both are
  // already selected — set the aggregate and the field explicitly.
  await page.getByTestId("widget-table").selectOption(tableId);
  await page.getByTestId("widget-agg").selectOption("sum");
  await page.getByTestId("widget-field").selectOption(amount.id);
  await page.getByRole("button", { name: "Add widget" }).click();

  // Exact match: getByText's default substring search can collide with the
  // freshly created workspace/app's own randomized name, which embeds a
  // timestamp that occasionally contains "60" as a substring.
  await expect(page.getByText("60", { exact: true })).toBeVisible();

  const stored = (await (
    await api.get(`/api/workspaces/${workspaceId}/applications/${appId}/dashboards`)
  ).json()) as { widgets: { kind: string; typeId: string; config: Record<string, unknown> }[] }[];
  const widget = stored[0]!.widgets[0]!;
  expect(widget.kind).toBe("stat");
  expect(widget.typeId).toBe(tableId);
  expect(widget.config).toEqual({ agg: "sum", fieldId: amount.id });

  await context.close();
});

test("a graph widget groups by a field and renders one bar per group", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const stage = await createField(api, workspaceId, appId, tableId, "dropdownselect", "Stage", {
    options: ["new", "won"],
  });

  for (const value of ["new", "new", "won"]) {
    await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [stage.id]: value } },
    });
  }

  const { context, page } = await openDashboards(
    browser,
    api,
    `/w/${workspaceId}/a/${appId}/dashboards`,
  );
  await page.getByPlaceholder("New dashboard").fill("Pipeline");
  await page.getByRole("button", { name: "Create" }).click();

  await page.getByTestId("widget-kind").selectOption("graph");
  await page.getByTestId("widget-table").selectOption(tableId);
  // agg stays "count"; the graph's own group-by field appears once "graph" is selected.
  await page.getByTestId("widget-groupby").selectOption(stage.id);
  await page.getByRole("button", { name: "Add widget" }).click();

  // Wait for the chart itself (a <canvas> ECharts renders into), not just
  // the absence of the "…" loading placeholder — that text is also absent
  // before the widget is added at all, so it raced ahead of the add-widget
  // mutation actually landing server-side and made the API read below flaky.
  await expect(page.locator("canvas")).toBeVisible();

  const stored = (await (
    await api.get(`/api/workspaces/${workspaceId}/applications/${appId}/dashboards`)
  ).json()) as { widgets: { kind: string; config: Record<string, unknown> }[] }[];
  const widget = stored[0]!.widgets[0]!;
  expect(widget.kind).toBe("graph");
  expect(widget.config.groupByFieldId).toBe(stage.id);

  await context.close();
});

/**
 * M40 P2 — a heatmap is the first chart of TWO dimensions: choosing it
 * reveals the "then by…" select, and the widget renders from `{key, key2,
 * value}` cells. The size preset rides along: "wide" must actually widen
 * the card, which is the host's half of the preset and the part a unit test
 * cannot see.
 */
test("a heatmap widget takes a second dimension, and the wide preset spans the row", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const stage = await createField(api, workspaceId, appId, tableId, "dropdownselect", "Stage", {
    options: ["new", "won"],
  });
  const channel = await createField(api, workspaceId, appId, tableId, "dropdownselect", "Channel", {
    options: ["web", "referral"],
  });
  for (const [stageValue, channelValue] of [
    ["new", "web"],
    ["new", "referral"],
    ["won", "web"],
  ] as const) {
    await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [stage.id]: stageValue, [channel.id]: channelValue } },
    });
  }

  const { context, page } = await openDashboards(
    browser,
    api,
    `/w/${workspaceId}/a/${appId}/dashboards`,
  );
  await page.getByPlaceholder("New dashboard").fill("Heat");
  await page.getByRole("button", { name: "Create" }).click();

  await page.getByTestId("widget-kind").selectOption("graph");
  await page.getByTestId("widget-table").selectOption(tableId);
  await page.getByTestId("widget-size").selectOption("xl");
  await page.getByTestId("widget-groupby").selectOption(stage.id);
  // The second dimension only exists once a 2-D type is chosen — and the
  // sort select leaves, since the endpoint ignores it for cells.
  await expect(page.getByTestId("widget-groupby2")).toHaveCount(0);
  await page.getByTestId("widget-graphtype").selectOption("heatmap");
  await expect(page.getByTestId("widget-sort")).toHaveCount(0);
  await page.getByTestId("widget-groupby2").selectOption(channel.id);
  await page.getByRole("button", { name: "Add widget" }).click();

  await expect(page.locator("canvas")).toBeVisible();

  // "Wide" is a grid fact: the card's box reaches (nearly) the grid's own
  // width, which a medium widget in the two-column layout never does.
  const card = page.locator("canvas").locator("xpath=ancestor::div[contains(@class,'border')][1]");
  const cardBox = await card.boundingBox();
  const gridBox = await page
    .locator("div.grid", { has: page.locator("canvas") })
    .first()
    .boundingBox();
  expect(cardBox, "widget card should render").not.toBeNull();
  expect(gridBox, "widget grid should render").not.toBeNull();
  expect((cardBox?.width ?? 0) / (gridBox?.width ?? 1)).toBeGreaterThan(0.9);

  const stored = (await (
    await api.get(`/api/workspaces/${workspaceId}/applications/${appId}/dashboards`)
  ).json()) as { widgets: { kind: string; config: Record<string, unknown> }[] }[];
  const widget = stored[0]!.widgets[0]!;
  expect(widget.config.graphType).toBe("heatmap");
  expect(widget.config.groupBy2FieldId).toBe(channel.id);
  expect(widget.config.size).toBe("xl");

  await context.close();
});

/**
 * The registry, not a fixed switch, is what makes a widget an extension
 * point — proven by a kind nothing here registers, saved directly through
 * the API (the way a maker's stored dashboard could hold one from a package
 * that was later uninstalled). The dashboard must render around it rather
 * than break.
 */
test("an unregistered widget kind renders a fallback instead of crashing the dashboard", async ({
  browser,
}) => {
  const { api, workspaceId, appId } = await freshApp();
  const created = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/dashboards`,
    { data: { name: "Mixed" } },
  );
  const dashboardId = ((await created.json()) as { id: string }).id;
  const patched = await api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/dashboards/${dashboardId}`,
    {
      data: {
        widgets: [{ id: "w1", kind: "pivotTable", title: "Not installed here", config: {} }],
      },
    },
  );
  expect(patched.ok(), await patched.text()).toBeTruthy();

  const { context, page } = await openDashboards(
    browser,
    api,
    `/w/${workspaceId}/a/${appId}/dashboards`,
  );
  await expect(page.getByText("Not installed here")).toBeVisible();
  await expect(page.getByText(/unknown widget kind/i)).toBeVisible();

  await context.close();
});

test("deleting a widget removes it from the dashboard", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const created = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/dashboards`,
    { data: { name: "One widget" } },
  );
  const dashboardId = ((await created.json()) as { id: string }).id;
  await api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/dashboards/${dashboardId}`,
    {
      data: { widgets: [{ id: "w1", kind: "stat", title: "Count", typeId: tableId, config: {} }] },
    },
  );

  const { context, page } = await openDashboards(
    browser,
    api,
    `/w/${workspaceId}/a/${appId}/dashboards`,
  );
  // getByText is case-insensitive substring matching by default, and the
  // add-widget form's own "count" aggregate option would match "Count" too.
  await expect(page.getByRole("heading", { name: "Count" })).toBeVisible();
  await page.getByRole("button", { name: "×" }).click();
  await expect(page.getByText("No widgets yet")).toBeVisible();

  const stored = (await (
    await api.get(`/api/workspaces/${workspaceId}/applications/${appId}/dashboards`)
  ).json()) as { widgets: unknown[] }[];
  expect(stored[0]!.widgets).toEqual([]);

  await context.close();
});
