import { expect, test } from "@playwright/test";
import { addMember, createField, entryPath, freshApp, oneEntryPath } from "./helpers";

/**
 * M62 P2 — data quality surfaced in the table.
 *
 * Typing the values made it possible to *know* a stored value is wrong (P1);
 * this is what a maker does about it. The report groups per field and per rule
 * so "37 records have an invalid email" is one line rather than thirty-seven.
 *
 * The way a value becomes wrong without anyone writing a wrong value is a
 * config edit — the maker removes a dropdown option, tightens a bound — which
 * is exactly why those checks are rules rather than value schemas (#168).
 */
function issuesPath(workspaceId: string, appId: string, typeId: string): string {
  return `/api/workspaces/${workspaceId}/applications/${appId}/entries/issues?typeId=${typeId}`;
}

interface Report {
  scanned: number;
  exact: boolean;
  records: number;
  fields: {
    fieldId: string;
    name: string;
    kind: string;
    count: number;
    rules: { error: string; count: number; entryIds: string[] }[];
  }[];
}

test("issues are grouped per field and per rule, with the records to jump to", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const stage = await createField(api, workspaceId, appId, tableId, "dropdownselect", "Stage", {
    options: ["draft", "review", "live"],
  });
  const rating = await createField(api, workspaceId, appId, tableId, "rating", "Rating", {
    max: 5,
  });

  const ids: Record<string, string> = {};
  for (const [stageValue, ratingValue] of [
    ["draft", 5],
    ["draft", 4],
    ["review", 3],
    ["live", 2],
  ] as const) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [stage.id]: stageValue, [rating.id]: ratingValue } },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
    ids[`${stageValue}-${ratingValue}`] = ((await created.json()) as { id: string }).id;
  }

  // Nothing wrong yet.
  const clean = (await (await api.get(issuesPath(workspaceId, appId, tableId))).json()) as Report;
  expect(clean.records).toBe(0);
  expect(clean.fields).toEqual([]);
  expect(clean.scanned).toBe(4);
  expect(clean.exact).toBe(true);

  // The maker tidies the dropdown and tightens the rating bound. Two edits,
  // four records, three of them now holding a value their field refuses.
  await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}/types/${stage.id}`, {
    data: { config: { options: ["review", "live"] } },
  });
  await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}/types/${rating.id}`, {
    data: { config: { max: 3 } },
  });

  const report = (await (await api.get(issuesPath(workspaceId, appId, tableId))).json()) as Report;
  expect(report.scanned).toBe(4);
  expect(report.exact).toBe(true);
  // The two "draft" rows are also the two over the rating bound — two records
  // carrying four issues between them, which is exactly why `records` and the
  // per-field counts are different numbers and both worth reporting.
  expect(report.records).toBe(2);

  const byField = new Map(report.fields.map((field) => [field.fieldId, field]));
  const stageIssues = byField.get(stage.id);
  expect(stageIssues?.name).toBe("Stage");
  expect(stageIssues?.kind).toBe("dropdownselect");
  expect(stageIssues?.count).toBe(2);
  // One rule, one line — not one line per record.
  expect(stageIssues?.rules).toHaveLength(1);
  expect(stageIssues?.rules[0]?.count).toBe(2);
  expect(stageIssues?.rules[0]?.error).toContain("configured options");
  expect(stageIssues?.rules[0]?.entryIds.sort()).toEqual([ids["draft-5"]!, ids["draft-4"]!].sort());

  const ratingIssues = byField.get(rating.id);
  expect(ratingIssues?.count).toBe(2);
  expect(ratingIssues?.rules[0]?.error).toContain("between 0 and 3");

  // Worst field first, so the indicator has something to point at.
  expect(report.fields[0]?.count).toBeGreaterThanOrEqual(report.fields[1]?.count ?? 0);
});

/**
 * The report is a read of the table, so it obeys the same rules every other
 * read does. A column a member cannot see must not be reported to them —
 * "your hidden salary column has 37 bad values" is a disclosure about the
 * data, not just about the schema.
 */
test("the report honours the field ACL and row-level security", async () => {
  const { api: owner, workspaceId, appId, tableId } = await freshApp();
  const stage = await createField(owner, workspaceId, appId, tableId, "dropdownselect", "Stage", {
    options: ["draft", "live"],
    acl: { read: "admin" },
  });
  const open = await createField(owner, workspaceId, appId, tableId, "dropdownselect", "Open", {
    options: ["yes", "no"],
  });
  await owner.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [stage.id]: "draft", [open.id]: "yes" } },
  });

  // Strand both values.
  await owner.patch(`/api/workspaces/${workspaceId}/applications/${appId}/types/${stage.id}`, {
    data: { config: { options: ["live"], acl: { read: "admin" } } },
  });
  await owner.patch(`/api/workspaces/${workspaceId}/applications/${appId}/types/${open.id}`, {
    data: { config: { options: ["no"] } },
  });

  const asOwner = (await (
    await owner.get(issuesPath(workspaceId, appId, tableId))
  ).json()) as Report;
  expect(asOwner.fields.map((field) => field.fieldId).sort()).toEqual([stage.id, open.id].sort());

  const member = await addMember(owner, workspaceId, "member");
  const asMember = (await (
    await member.api.get(issuesPath(workspaceId, appId, tableId))
  ).json()) as Report;
  expect(
    asMember.fields.map((field) => field.fieldId),
    "the admin-only column must not be reported to a member",
  ).toEqual([open.id]);
});

/**
 * The workflow the roadmap describes: filter to the issue, then fix with the
 * tools that already exist. The report hands back record ids precisely so the
 * fix does not need a new screen — a normal update clears the issue.
 */
test("fixing a record with an ordinary update clears it from the report", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const stage = await createField(api, workspaceId, appId, tableId, "dropdownselect", "Stage", {
    options: ["draft", "live"],
  });
  await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [stage.id]: "draft" } },
  });
  await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}/types/${stage.id}`, {
    data: { config: { options: ["live"] } },
  });

  const before = (await (await api.get(issuesPath(workspaceId, appId, tableId))).json()) as Report;
  expect(before.records).toBe(1);
  const [stranded] = before.fields[0]!.rules[0]!.entryIds;

  const fixed = await api.patch(oneEntryPath(workspaceId, appId, tableId, stranded!), {
    data: { data: { [stage.id]: "live" } },
  });
  expect(fixed.ok(), await fixed.text()).toBeTruthy();

  const after = (await (await api.get(issuesPath(workspaceId, appId, tableId))).json()) as Report;
  expect(after.records).toBe(0);
  expect(after.fields).toEqual([]);
});

/**
 * "Show me the records with this issue" is served by the ordinary list route
 * with `?ids=`, not by a filter — validity is a plugin predicate and cannot be
 * a SQL one. Going through the list pipeline is what keeps the ACL, the paging
 * and the cell wrapping right for free.
 */
test("the list route narrows to the records the report named", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const stage = await createField(api, workspaceId, appId, tableId, "dropdownselect", "Stage", {
    options: ["draft", "live"],
  });
  for (const value of ["draft", "live", "live"]) {
    await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [stage.id]: value } },
    });
  }
  await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}/types/${stage.id}`, {
    data: { config: { options: ["live"] } },
  });

  const report = (await (await api.get(issuesPath(workspaceId, appId, tableId))).json()) as Report;
  const ids = report.fields[0]!.rules[0]!.entryIds;
  expect(ids).toHaveLength(1);

  const narrowed = await api.get(
    `${entryPath(workspaceId, appId)}?typeId=${tableId}&ids=${ids.join(",")}`,
  );
  expect(narrowed.ok(), await narrowed.text()).toBeTruthy();
  const rows = (await narrowed.json()) as { id: string }[];
  expect(rows.map((row) => row.id)).toEqual(ids);

  // An explicit but empty list means "these zero records", not "no filter" —
  // otherwise clearing a selection would silently show the whole table.
  const empty = await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}&ids=`);
  expect(((await empty.json()) as unknown[]).length).toBe(0);

  // And no `ids` at all still means every record.
  const all = await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`);
  expect(((await all.json()) as unknown[]).length).toBe(3);
});
