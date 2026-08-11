import { expect, test } from "@playwright/test";
import { API_BASE, createField, entryPath, freshApp, openTable } from "./helpers";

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
