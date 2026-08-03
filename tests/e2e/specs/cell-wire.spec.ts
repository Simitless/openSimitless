import { expect, test } from "@playwright/test";
import { createField, entryPath, freshApp, oneEntryPath } from "./helpers";

/**
 * The wire shape itself (DESIGN-FIELD-TYPES.md §10 Q2).
 *
 * Every other spec unwraps with `dataOf` because it cares about the value, not
 * the envelope. If all of them did that and none asserted the envelope, the
 * contract would be untested — so this is where the envelope is pinned.
 */
test("a record's values arrive tagged with their kind", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");
  const score = await createField(api, workspaceId, appId, tableId, "number", "Score");
  const tags = await createField(api, workspaceId, appId, tableId, "tags", "Tags");

  const created = await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: tableId,
      data: { [title.id]: "Ada", [score.id]: 42, [tags.id]: ["x", "y"] },
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const entry = (await created.json()) as { id: string; data: Record<string, unknown> };

  // The create response is a wire record like any other.
  expect(entry.data[title.id]).toEqual({ kind: "text", value: "Ada" });
  expect(entry.data[score.id]).toEqual({ kind: "number", value: 42 });
  expect(entry.data[tags.id]).toEqual({ kind: "tags", value: ["x", "y"] });

  // …and so is the list.
  const list = await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`);
  const rows = (await list.json()) as { data: Record<string, unknown> }[];
  expect(rows[0]?.data[score.id]).toEqual({ kind: "number", value: 42 });
});

/**
 * The round trip a client actually performs: read a record, change one field,
 * send the whole thing back. The values it sends back are cells, because that
 * is what it read — so the write path has to take them.
 */
test("a client can send back the cells it was given", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");
  const score = await createField(api, workspaceId, appId, tableId, "number", "Score");

  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [title.id]: "Ada", [score.id]: 1 } },
  });
  const entry = (await created.json()) as { id: string; data: Record<string, unknown> };

  // Echo the record back verbatim, with one cell's value changed.
  const echoed = { ...entry.data, [score.id]: { kind: "number", value: 99 } };
  const updated = await api.patch(oneEntryPath(workspaceId, appId, tableId, entry.id), {
    data: { data: echoed },
  });
  expect(updated.ok(), await updated.text()).toBeTruthy();
  const after = (await updated.json()) as { data: Record<string, unknown> };
  expect(after.data[score.id]).toEqual({ kind: "number", value: 99 });
  expect(after.data[title.id]).toEqual({ kind: "text", value: "Ada" });

  // The bare spelling still works too — an integration or a curl sends that.
  const bare = await api.patch(oneEntryPath(workspaceId, appId, tableId, entry.id), {
    data: { data: { [title.id]: "Grace" } },
  });
  expect(bare.ok(), await bare.text()).toBeTruthy();
  expect(((await bare.json()) as { data: Record<string, unknown> }).data[title.id]).toEqual({
    kind: "text",
    value: "Grace",
  });
});

/**
 * §10 Q4: a value that no longer parses is surfaced, not thrown.
 *
 * The reachable way to strand a value is the one the migration kept coming
 * back to: a maker edits a dropdown's options and the rows holding the removed
 * one are suddenly invalid. That is precisely why `field-select` keeps
 * membership as a rule rather than in its value schema — so a stored value is
 * reported, not blanked on every read.
 */
test("a value stranded by a config edit degrades its own cell, not the request", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const stage = await createField(api, workspaceId, appId, tableId, "dropdownselect", "Stage", {
    options: ["draft", "live"],
  });

  for (const value of ["draft", "live"]) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [stage.id]: value } },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
  }

  // The maker tidies up the dropdown; "draft" is gone.
  const edited = await api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${stage.id}`,
    { data: { config: { options: ["live"] } } },
  );
  expect(edited.ok(), await edited.text()).toBeTruthy();

  const list = await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`);
  // The request succeeds — that is the whole point of Q4.
  expect(list.ok(), await list.text()).toBeTruthy();
  const rows = (await list.json()) as { data: Record<string, unknown> }[];
  const cells = rows.map((row) => row.data[stage.id] as Record<string, unknown>);

  const stranded = cells.find((cell) => cell?.invalid === true);
  expect(
    stranded,
    "the row holding the removed option must arrive as an invalid cell",
  ).toBeTruthy();
  expect(stranded?.kind).toBe("dropdownselect");
  expect(stranded?.value).toBeNull();
  expect(stranded?.raw, "the original value is kept, not discarded").toBe("draft");
  expect(typeof stranded?.error).toBe("string");

  // The row that still matches is untouched.
  expect(cells.find((cell) => cell?.invalid !== true)).toEqual({
    kind: "dropdownselect",
    value: "live",
  });
});

/**
 * The guest/anonymous read (`routes/open.ts`) is a separate code path from
 * the member routes above — it never called `toWire` and returned bare
 * values until this was found and fixed. Pinned here so it cannot regress
 * silently the way the other eighteen call sites did before `wire.ts`.
 */
test("the public open-app read is a wire record too", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");

  const opened = await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { open: true },
  });
  expect(opened.ok(), await opened.text()).toBeTruthy();

  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [title.id]: "Ada" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();

  // The route gates on the app's `open` flag, not on who is asking — the
  // owner's own context exercises the same unauthenticated code path a
  // guest hits, exactly as record-i18n.spec.ts's open-page test does.
  const guestRead = await api.get(`/api/open/${workspaceId}/${appId}/entries?typeId=${tableId}`);
  expect(guestRead.ok(), await guestRead.text()).toBeTruthy();
  const { entries } = (await guestRead.json()) as {
    entries: { id: string; typeId: string; data: Record<string, unknown> }[];
  };
  expect(entries[0]?.typeId).toBe(tableId);
  expect(entries[0]?.data[title.id]).toEqual({ kind: "text", value: "Ada" });
});
