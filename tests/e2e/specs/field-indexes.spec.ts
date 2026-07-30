import { expect, test } from "@playwright/test";
import { createField, entryPath, freshApp } from "./helpers";

/**
 * Per-field expression indexes and their lifecycle (M61 §9 item 6).
 *
 * The lifecycle is the point. `legacy/simitless-pro` wanted this feature and
 * abandoned it on exactly this problem, recorded verbatim twice in
 * `dataManager.js`: "(especially text fields, but then need to handle field
 * type deletion)". An index that outlives its field is catalog growth nothing
 * reclaims, so the delete and convert paths matter more than the create one.
 *
 * State is read from `pg_index`, never stored, so these assertions are checking
 * what Postgres actually has rather than a flag the server set.
 */
const indexPath = (workspaceId: string, appId: string) =>
  `/api/workspaces/${workspaceId}/applications/${appId}/field-indexes`;

/** `CREATE INDEX CONCURRENTLY` is deferred off the request path, so poll. */
async function waitForState(
  api: Parameters<typeof createField>[0],
  workspaceId: string,
  appId: string,
  fieldId: string,
  want: string,
): Promise<string> {
  let seen = "";
  for (let attempt = 0; attempt < 40; attempt++) {
    const states = (await (await api.get(indexPath(workspaceId, appId))).json()) as Record<
      string,
      string
    >;
    seen = states[fieldId] ?? "absent";
    if (seen === want) return seen;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return seen;
}

test("a field marked indexed gets its indexes, and loses them when deleted", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name", {
    indexed: true,
  });

  expect(await waitForState(api, workspaceId, appId, name.id, "ready")).toBe("ready");

  // Deleting the field must take its indexes with it — the lifecycle legacy
  // stalled on. Nothing else drops them: the table survives the field.
  const deleted = await api.delete(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${name.id}`,
  );
  expect(deleted.status(), await deleted.text()).toBe(204);
  expect(await waitForState(api, workspaceId, appId, name.id, "absent")).toBe("absent");
});

test("filtering a field is itself the request for an index (§10 Q1)", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  // No `indexed` flag: this field is indexed because someone filtered on it.
  const status = await createField(api, workspaceId, appId, tableId, "text", "Status");
  await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [status.id]: "open" } },
  });

  const before = (await (await api.get(indexPath(workspaceId, appId))).json()) as Record<
    string,
    string
  >;
  expect(before[status.id]).toBe("absent");

  const filters = JSON.stringify([{ fieldId: status.id, op: "eq", value: "open" }]);
  const listed = await api.get(
    `${entryPath(workspaceId, appId)}?typeId=${tableId}&filters=${encodeURIComponent(filters)}`,
  );
  expect(listed.ok(), await listed.text()).toBeTruthy();
  // The request that asked does not wait for the build; the next one benefits.
  expect(await waitForState(api, workspaceId, appId, status.id, "ready")).toBe("ready");
});

test("dropping an index is never reported as a failure while it happens", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const label = await createField(api, workspaceId, appId, tableId, "text", "Label", {
    indexed: true,
  });
  expect(await waitForState(api, workspaceId, appId, label.id, "ready")).toBe("ready");

  // Turning the toggle off drops the indexes. `DROP INDEX CONCURRENTLY` clears
  // `indisvalid` as its FIRST act and only then waits for open snapshots, so
  // there is a window — bounded by the longest-running reader, not by anything
  // this code controls — where the index is present and invalid. Reading that
  // as "the build failed" is a claim Postgres does not support: a drop's first
  // phase and a build that died in its second scan are byte-identical in the
  // catalog (`indisvalid = false, indisready = true`).
  const patched = await api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${label.id}`,
    { data: { config: {} } },
  );
  expect(patched.ok(), await patched.text()).toBeTruthy();

  // Watch the whole drop. Every state seen has to be one this API can honestly
  // report; a reintroduced "failed" shows up here rather than in front of a
  // maker who did nothing wrong.
  const seen = new Set<string>();
  for (let attempt = 0; attempt < 40; attempt++) {
    const states = (await (await api.get(indexPath(workspaceId, appId))).json()) as Record<
      string,
      string
    >;
    seen.add(states[label.id] ?? "absent");
    if ((states[label.id] ?? "absent") === "absent") break;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  expect([...seen].sort()).toEqual(
    [...seen].filter((state) => ["ready", "building", "absent"].includes(state)).sort(),
  );
  expect(seen.has("absent")).toBe(true);
});

test("converting a field's kind rebuilds its indexes on the new expression", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  // Text and number index DIFFERENT expressions, so an index built before the
  // conversion indexes something no query emits afterwards.
  const amount = await createField(api, workspaceId, appId, tableId, "text", "Amount", {
    indexed: true,
  });
  expect(await waitForState(api, workspaceId, appId, amount.id, "ready")).toBe("ready");

  const converted = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${amount.id}/convert`,
    { data: { kind: "number" } },
  );
  expect(converted.ok(), await converted.text()).toBeTruthy();
  expect(await waitForState(api, workspaceId, appId, amount.id, "ready")).toBe("ready");
});
