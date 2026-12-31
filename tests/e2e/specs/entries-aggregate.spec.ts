import { expect, test } from "./fixtures";
import { API_BASE, createField, createTable, entryPath, freshApp, openTable } from "./helpers";

/**
 * The aggregation endpoint — grouped measures the size of the groups, not the
 * rows. This is the query a trial balance asks, so the cases are ledger-shaped
 * on purpose: sums stay exact decimal strings, dates bucket in a zone, and
 * the same filters the list route takes narrow the population first.
 */

async function ledger() {
  const app = await freshApp();
  const { api, workspaceId, appId, tableId } = app;
  const account = await createField(api, workspaceId, appId, tableId, "dropdownselect", "Account", {
    options: ["cash", "sales", "fees"],
  });
  const amount = await createField(api, workspaceId, appId, tableId, "number", "Amount");
  const at = await createField(api, workspaceId, appId, tableId, "datetime", "At");

  const rows: [string, number, string][] = [
    ["cash", 100.1, "2026-01-05T10:00:00.000Z"],
    ["cash", 200.2, "2026-01-20T10:00:00.000Z"],
    ["sales", -300.3, "2026-02-01T10:00:00.000Z"],
    ["fees", 12.5, "2026-02-10T10:00:00.000Z"],
  ];
  for (const [acc, amt, when] of rows) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [account.id]: acc, [amount.id]: amt, [at.id]: when } },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
  }
  return { ...app, account, amount, at };
}

const aggregateUrl = (workspaceId: string, appId: string, params: Record<string, string>): string =>
  `${API_BASE}/api/workspaces/${workspaceId}/applications/${appId}/entries/aggregate?${new URLSearchParams(params)}`;

test("grouped sums come back exact, keyed by field id, in group-key order", async () => {
  const { api, workspaceId, appId, tableId, account, amount } = await ledger();
  const response = await api.get(
    aggregateUrl(workspaceId, appId, {
      typeId: tableId,
      groupBy: JSON.stringify([{ fieldId: account.id }]),
      measures: JSON.stringify([{ fieldId: amount.id, fn: "sum" }]),
    }),
  );
  expect(response.ok(), await response.text()).toBeTruthy();
  const { groups, truncated } = (await response.json()) as {
    groups: {
      key: Record<string, string | null>;
      count: number;
      measures: Record<string, string | null>;
    }[];
    truncated: boolean;
  };
  expect(truncated).toBe(false);
  expect(groups.map((group) => group.key[account.id])).toEqual(["cash", "fees", "sales"]);
  const byAccount = Object.fromEntries(groups.map((g) => [g.key[account.id], g]));
  // 100.1 + 200.2 must be "300.3", not "300.29999999999995" — the sum
  // happened in SQL numeric and travelled as text.
  expect(byAccount.cash?.measures[`${amount.id}:sum`]).toBe("300.3");
  expect(byAccount.cash?.count).toBe(2);
  expect(byAccount.sales?.measures[`${amount.id}:sum`]).toBe("-300.3");
});

test("date fields bucket by month; bare date grouping is refused with the reason", async () => {
  const { api, workspaceId, appId, tableId, amount, at } = await ledger();
  const byMonth = await api.get(
    aggregateUrl(workspaceId, appId, {
      typeId: tableId,
      groupBy: JSON.stringify([{ fieldId: at.id, bucket: "month" }]),
      measures: JSON.stringify([{ fieldId: amount.id, fn: "sum" }]),
    }),
  );
  expect(byMonth.ok(), await byMonth.text()).toBeTruthy();
  const { groups } = (await byMonth.json()) as {
    groups: { key: Record<string, string | null>; measures: Record<string, string | null> }[];
  };
  expect(groups.map((group) => group.key[at.id])).toEqual(["2026-01", "2026-02"]);
  expect(groups[0]?.measures[`${amount.id}:sum`]).toBe("300.3");

  const bare = await api.get(
    aggregateUrl(workspaceId, appId, {
      typeId: tableId,
      groupBy: JSON.stringify([{ fieldId: at.id }]),
      measures: "[]",
    }),
  );
  expect(bare.status()).toBe(400);
  expect(await bare.text()).toContain("bucket");
});

test("a plain date is grouped by the month it says, whoever asks", async () => {
  const { api, workspaceId, appId, tableId, amount } = await ledger();
  const day = await createField(api, workspaceId, appId, tableId, "date", "Issued");
  for (const [date, net] of [
    ["2025-03-01", 5],
    ["2025-03-31", 7],
    ["2025-04-01", 11],
  ] as const)
    await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [day.id]: date, [amount.id]: net } },
    });
  // Far enough west that a day read as an instant would be the day before.
  const headers = { "X-Time-Zone": "Pacific/Honolulu" };
  const pivot = await api.get(
    aggregateUrl(workspaceId, appId, {
      typeId: tableId,
      groupBy: JSON.stringify([{ fieldId: day.id, bucket: "month" }]),
      measures: JSON.stringify([{ fieldId: amount.id, fn: "sum" }]),
    }),
    { headers },
  );
  const { groups } = (await pivot.json()) as {
    groups: { key: Record<string, string | null>; measures: Record<string, string | null> }[];
  };
  const sums = groups.map((group) => [group.key[day.id], group.measures[`${amount.id}:sum`]]);
  expect(sums).toContainEqual(["2025-03", "12"]);
  expect(sums).toContainEqual(["2025-04", "11"]);

  // And in a dashboard's chart, which asks another way.
  const chart = await api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/stats?${new URLSearchParams({
      typeId: tableId,
      agg: "sum",
      fieldId: amount.id,
      groupBy: day.id,
      groupUnit: "month",
    })}`,
    { headers },
  );
  expect(chart.ok(), await chart.text()).toBeTruthy();
  expect(await chart.json()).toEqual(
    expect.arrayContaining([
      { key: "2025-03", value: 12 },
      { key: "2025-04", value: 11 },
    ]),
  );
});

test("filters narrow the population before grouping, exactly as on the list", async () => {
  const { api, workspaceId, appId, tableId, account, amount } = await ledger();
  const response = await api.get(
    aggregateUrl(workspaceId, appId, {
      typeId: tableId,
      groupBy: JSON.stringify([{ fieldId: account.id }]),
      measures: JSON.stringify([{ fieldId: amount.id, fn: "sum" }]),
      filters: JSON.stringify([{ fieldId: account.id, op: "eq", value: "cash" }]),
    }),
  );
  expect(response.ok(), await response.text()).toBeTruthy();
  const { groups } = (await response.json()) as {
    groups: { key: Record<string, string | null> }[];
  };
  expect(groups).toHaveLength(1);
  expect(groups[0]?.key[account.id]).toBe("cash");
});

test("a non-numeric measure is refused with the field named", async () => {
  const { api, workspaceId, appId, tableId, account } = await ledger();
  const response = await api.get(
    aggregateUrl(workspaceId, appId, {
      typeId: tableId,
      groupBy: JSON.stringify([{ fieldId: account.id }]),
      measures: JSON.stringify([{ fieldId: account.id, fn: "sum" }]),
    }),
  );
  expect(response.status()).toBe(400);
  expect(await response.text()).toContain("Account");
});

test("the pivot view renders the report in the browser, subtotalled exactly", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId, account, amount } = await ledger();
  const perspective = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives`,
    {
      data: {
        typeId: tableId,
        name: "Balance",
        viewKind: "pivot",
        config: {
          pivot: {
            rows: [{ fieldId: account.id }],
            measures: [{ fieldId: amount.id, fn: "sum" }],
          },
        },
      },
    },
  );
  expect(perspective.ok(), await perspective.text()).toBeTruthy();
  const { id: perspectiveId } = (await perspective.json()) as { id: string };

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await openTable(page, workspaceId, appId, perspectiveId);

  const pivot = page.getByTestId("pivot-view");
  await expect(pivot).toBeVisible();
  // The cash row shows the EXACT sum — 100.1 + 200.2 summed in the database,
  // not 300.29999999999995 summed in a float.
  const cashRow = pivot.locator("tr").filter({ hasText: "cash" });
  await expect(cashRow).toContainText("300.3");
  // The grand total row folds every account together: 300.3 - 300.3 + 12.5.
  const total = pivot.locator("tr[data-depth='1']");
  await expect(total).toContainText("12.5");

  await context.close();
});

test("relation keys resolve to labels and a parent map; the pivot rolls the tree up", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();

  // A chart of accounts: a table that relates to itself. Exactly one
  // self-relation is what makes the endpoint send `parentOf` back.
  const accounts = await createTable(api, workspaceId, appId, "Accounts");
  const accName = await createField(api, workspaceId, appId, accounts.id, "text", "Name");
  const accParent = await createField(
    api,
    workspaceId,
    appId,
    accounts.id,
    "objectselect",
    "Parent",
    {
      targetTypeId: accounts.id,
    },
  );
  const mkAccount = async (name: string, parentId?: string): Promise<string> => {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: {
        typeId: accounts.id,
        data: { [accName.id]: name, ...(parentId ? { [accParent.id]: parentId } : {}) },
      },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
    return ((await created.json()) as { id: string }).id;
  };
  const charges = await mkAccount("6 Charges");
  const personnel = await mkAccount("61 Personnel", charges);
  const salaries = await mkAccount("6110 Salaries", personnel);
  const produits = await mkAccount("7 Produits");

  const account = await createField(api, workspaceId, appId, tableId, "objectselect", "Account", {
    targetTypeId: accounts.id,
  });
  const amount = await createField(api, workspaceId, appId, tableId, "number", "Amount");
  // 6 Charges itself is never posted to — its row exists only because its
  // descendants do, which is exactly what the rollup must surface.
  const postings: [string, number][] = [
    [salaries, 100.1],
    [salaries, 200.2],
    [personnel, 10],
    [produits, -5.25],
  ];
  for (const [target, value] of postings) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [account.id]: target, [amount.id]: value } },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
  }

  const response = await api.get(
    aggregateUrl(workspaceId, appId, {
      typeId: tableId,
      groupBy: JSON.stringify([{ fieldId: account.id }]),
      measures: JSON.stringify([{ fieldId: amount.id, fn: "sum" }]),
    }),
  );
  expect(response.ok(), await response.text()).toBeTruthy();
  const { refs } = (await response.json()) as {
    refs: Record<
      string,
      { labels: Record<string, string>; parentOf?: Record<string, string | null> }
    >;
  };
  const accountRefs = refs[account.id];
  // Labels cover the posted ids AND the never-posted ancestor.
  expect(accountRefs?.labels[salaries]).toBe("6110 Salaries");
  expect(accountRefs?.labels[charges]).toBe("6 Charges");
  expect(accountRefs?.parentOf).toEqual({
    [salaries]: personnel,
    [personnel]: charges,
    [charges]: null,
    [produits]: null,
  });

  const perspective = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives`,
    {
      data: {
        typeId: tableId,
        name: "Trial balance",
        viewKind: "pivot",
        config: {
          pivot: {
            rows: [{ fieldId: account.id, rollup: true }],
            measures: [{ fieldId: amount.id, fn: "sum" }],
          },
        },
      },
    },
  );
  expect(perspective.ok(), await perspective.text()).toBeTruthy();
  const { id: perspectiveId } = (await perspective.json()) as { id: string };

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await openTable(page, workspaceId, appId, perspectiveId);

  const pivot = page.getByTestId("pivot-view");
  await expect(pivot).toBeVisible();
  // Every ancestor's sum is the exact fold of its own postings and its
  // descendants': 6 Charges = 100.1 + 200.2 + 10, decimal all the way.
  const rowFor = (name: string) => pivot.locator("tr").filter({ hasText: name }).first();
  await expect(rowFor("6 Charges")).toContainText("310.3");
  await expect(rowFor("61 Personnel")).toContainText("310.3");
  await expect(rowFor("6110 Salaries")).toContainText("300.3");
  await expect(rowFor("7 Produits")).toContainText("-5.25");
  // Depth is drawn as indentation on the label cell, two levels down.
  await expect(rowFor("6110 Salaries").locator("td").first()).toHaveAttribute(
    "style",
    /padding-left: 2\.75rem/,
  );
  // The grand total folds only the roots — descendants must not double-count.
  const total = pivot.locator("tr").filter({ hasText: "Total" }).last();
  await expect(total).toContainText("305.05");

  await context.close();
});
