import { expect, test } from "@playwright/test";
import { addMember, createField, entryPath, freshApp } from "./helpers";

/**
 * The dashboard aggregation endpoint has to obey the same three read controls
 * every other entry-reading surface does.
 *
 * `entryReadAccess` exists precisely because these checks were once inlined in
 * the entries route alone, so anything reading records another way skipped
 * them — and its own docstring lists **dashboards** among the surfaces that
 * use it. The stats endpoint never did. It is reachable by any member of the
 * workspace with access to the app, and it will read any column of any table:
 *
 * - `agg=min|max&fieldId=…` returns a REAL STORED VALUE, not a derived one;
 * - `groupBy=…` returns the distinct values of a column as its bucket keys;
 * - the x/y mode returns up to 5000 RAW POINTS, one per record;
 * - and the histogram's bin labels are the column's own minimum and maximum.
 *
 * So a field ACL, a type ACL and row-level security were each bypassable by
 * asking a chart instead of asking the table. These specs are the proof; each
 * one failed before the fix.
 */

/** The value the owner keeps to themselves, distinctive enough to grep for. */
const SECRET = 123456;

test("an aggregation cannot read a field the role may not read", async () => {
  const { api: owner, workspaceId, appId, tableId } = await freshApp();
  const salary = await createField(owner, workspaceId, appId, tableId, "number", "Salary");
  const hours = await createField(owner, workspaceId, appId, tableId, "number", "Hours");
  const restricted = await owner.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${salary.id}`,
    { data: { config: { acl: { read: "owner" } } } },
  );
  expect(restricted.ok(), await restricted.text()).toBeTruthy();

  for (const [salaryValue, hoursValue] of [
    [SECRET, 10],
    [SECRET + 1, 20],
  ] as const) {
    const created = await owner.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [salary.id]: salaryValue, [hours.id]: hoursValue } },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
  }

  // An admin: high enough to build dashboards, not high enough to read the
  // column. That is the whole point of `read: "owner"`.
  const admin = await addMember(owner, workspaceId, "admin");
  const stats = (query: string) =>
    admin.api.get(
      `/api/workspaces/${workspaceId}/applications/${appId}/stats?typeId=${tableId}&${query}`,
    );

  // `max` hands back a stored value verbatim — the sharpest of the four.
  const max = await stats(`agg=max&fieldId=${salary.id}`);
  expect(
    max.ok() ? await max.text() : "",
    "max() handed over a value the field ACL denies",
  ).not.toContain(String(SECRET));

  // Grouping enumerates the column instead of summarising it.
  const grouped = await stats(`agg=count&groupBy=${salary.id}`);
  expect(
    grouped.ok() ? await grouped.text() : "",
    "groupBy enumerated a column the field ACL denies",
  ).not.toContain(String(SECRET));

  // The x/y mode is not an aggregation at all: it returns the rows.
  const series = await stats(`x=${hours.id}&y=${encodeURIComponent(JSON.stringify([salary.id]))}`);
  expect(
    series.ok() ? await series.text() : "",
    "the x/y series returned raw values of a field the ACL denies",
  ).not.toContain(String(SECRET));

  // And a histogram's axis labels are the column's own min and max.
  const histogram = await stats(`binX=${salary.id}&binY=${hours.id}&bins=2`);
  expect(
    histogram.ok() ? await histogram.text() : "",
    "the histogram's bin labels leaked the range of a field the ACL denies",
  ).not.toContain(String(SECRET));
});

/**
 * The same rule, one step removed. A calculation is a *view* of the fields it
 * reads, so `effectiveReadAcl` has always made a formula echoing a restricted
 * column as restricted as the column — that is what keeps the scrub honest.
 * Both aggregation endpoints checked the field's OWN acl instead, so the
 * laundering route that `formula-acl.spec.ts` closed on the read path was
 * still open on the summarise path.
 */
test("an aggregation cannot launder a hidden field through a calculation", async () => {
  const { api: owner, workspaceId, appId, tableId } = await freshApp();
  const salary = await createField(owner, workspaceId, appId, tableId, "number", "Salary");
  await owner.patch(`/api/workspaces/${workspaceId}/applications/${appId}/types/${salary.id}`, {
    data: { config: { acl: { read: "owner" } } },
  });
  const echo = await owner.post(`/api/workspaces/${workspaceId}/applications/${appId}/types`, {
    data: {
      parentId: tableId,
      kind: "calculation",
      name: "Echo",
      config: { formula: `{{${salary.id}}}` },
    },
  });
  expect(echo.ok(), await echo.text()).toBeTruthy();
  const { id: echoId } = (await echo.json()) as { id: string };
  const created = await owner.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [salary.id]: SECRET } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();

  const admin = await addMember(owner, workspaceId, "admin");

  // The dashboard endpoint…
  const stats = await admin.api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/stats?typeId=${tableId}&agg=max&fieldId=${echoId}`,
  );
  expect(
    stats.ok() ? await stats.text() : "",
    "a chart read a restricted column through a calculation",
  ).not.toContain(String(SECRET));

  // …and the entries aggregation, which had the guard but not the inheritance.
  const measures = encodeURIComponent(JSON.stringify([{ fieldId: echoId, fn: "max" }]));
  const aggregated = await admin.api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/entries/aggregate?typeId=${tableId}&measures=${measures}`,
  );
  expect(
    aggregated.ok() ? await aggregated.text() : "",
    "the aggregate endpoint read a restricted column through a calculation",
  ).not.toContain(String(SECRET));
});

test("an aggregation over a type the role may not read is refused", async () => {
  const { api: owner, workspaceId, appId, tableId } = await freshApp();
  const amount = await createField(owner, workspaceId, appId, tableId, "number", "Amount");
  // The type itself is admin-only — legacy's per-type user rights.
  const locked = await owner.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}`,
    { data: { config: { acl: { read: "admin" } } } },
  );
  expect(locked.ok(), await locked.text()).toBeTruthy();
  await owner.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [amount.id]: 7 } },
  });

  const member = await addMember(owner, workspaceId, "member");
  const counted = await member.api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/stats?typeId=${tableId}&agg=count`,
  );
  expect(counted.status(), "a member counted the rows of a table they may not read").toBe(403);
});

test("row-level security scopes an aggregation to the rows the member owns", async () => {
  const { api: owner, workspaceId, appId, tableId } = await freshApp();
  const amount = await createField(owner, workspaceId, appId, tableId, "number", "Amount");
  const scoped = await owner.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}`,
    { data: { config: { rowLevel: { read: true } } } },
  );
  expect(scoped.ok(), await scoped.text()).toBeTruthy();

  // Two rows the owner made, one the member made.
  for (const value of [100, 200]) {
    await owner.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [amount.id]: value } },
    });
  }
  const member = await addMember(owner, workspaceId, "member");
  const mine = await member.api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [amount.id]: 5 } },
  });
  expect(mine.ok(), await mine.text()).toBeTruthy();

  const counted = await member.api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/stats?typeId=${tableId}&agg=count`,
  );
  expect(counted.ok(), await counted.text()).toBeTruthy();
  expect(
    (await counted.json()) as { value: number },
    "the count included rows the member may not read",
  ).toEqual({ value: 1 });

  // A sum is the same leak with a sharper edge: 305 would be everybody's.
  const summed = await member.api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/stats?typeId=${tableId}&agg=sum&fieldId=${amount.id}`,
  );
  expect(summed.ok(), await summed.text()).toBeTruthy();
  expect((await summed.json()) as { value: number }).toEqual({ value: 5 });
});
