import { expect, test } from "./fixtures";
import { createField, createTable, dataOf, entryPath, freshApp, proveStepUp } from "./helpers";

/**
 * #393 — a table exported and imported again holds the same values; and the
 * export is written on the workspace's clock (B110's first rule).
 *
 * A date & time used to be written to the minute in UTC or its pin, so a moment
 * stamped by a clock came back without its seconds; a period's text did not
 * come back at all, and the import said so to nobody. A workspace in Vancouver
 * got every export in Greenwich's time.
 */

/** A CSV line's cells, honouring "quoted, fields" and doubled quotes. */
function cells(line: string): string[] {
  const out: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      out.push(cell);
      cell = "";
    } else cell += c;
  }
  out.push(cell);
  return out;
}

test("an export imports back to the same values, written on the workspace's clock", async () => {
  const { api, password, workspaceId, appId, tableId } = await freshApp();
  const zoned = await api.patch(`/api/workspaces/${workspaceId}`, {
    data: { defaultZone: "America/Vancouver" },
  });
  expect(zoned.status(), await zoned.text()).toBe(200);

  const kinds = [
    ["text", "Label", {}],
    ["datetime", "When", {}],
    ["datetime", "Paris", { zone: "Europe/Paris" }],
    ["startend", "Span", {}],
    ["date", "Day", {}],
  ] as const;
  const fieldsOf = async (table: string) => {
    const made: { id: string }[] = [];
    for (const [kind, name, config] of kinds)
      made.push(await createField(api, workspaceId, appId, table, kind, name, config));
    return made;
  };
  const source = await fieldsOf(tableId);

  const STAMPED = "2026-08-05T02:34:56.789Z"; // 19:34:56.789 on the 4th in Vancouver
  const original = {
    [source[0]!.id]: "stamped by a clock",
    [source[1]!.id]: STAMPED,
    [source[2]!.id]: STAMPED,
    [source[3]!.id]: {
      start: "2026-08-05T02:00:00.000Z",
      end: "2026-08-05T03:00:00.000Z",
      recurrence: { freq: "weekly" },
    },
    [source[4]!.id]: "2026-08-04",
  };
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: original },
  });
  expect(created.status(), await created.text()).toBe(201);
  const stored = dataOf(await created.json());

  await proveStepUp(api, password);
  const exported = await api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/export?typeId=${tableId}&format=csv`,
  );
  expect(exported.ok(), await exported.text()).toBeTruthy();
  const [header, line] = (await exported.text()).split("\r\n");
  expect(cells(header!)).toEqual(["Label", "When", "Paris", "Span", "Day"]);
  const row = cells(line!);
  // On the workspace's clock, with its offset and its seconds; the pinned
  // column on its own.
  expect(row[1]).toBe("2026-08-04 19:34:56.789 -07:00");
  expect(row[2]).toBe("2026-08-05 04:34:56.789 +02:00");
  // The rule says the zone it repeats in (#394), the workspace's here, so an
  // import from Tokyo below brings back a Vancouver event and not a Tokyo one.
  expect(row[3]).toBe(
    "2026-08-04 19:00 -07:00 → 2026-08-04 20:00 -07:00 (every 1 weekly in America/Vancouver)",
  );

  // Into an empty copy of the table, by somebody who says they are in Tokyo:
  // the offsets decide, not the importer's zone.
  const copy = await createTable(api, workspaceId, appId, "Copy");
  const target = await fieldsOf(copy.id);
  const imported = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/import`, {
    data: { typeId: copy.id, columns: target.map((field) => field.id), rows: [row] },
    headers: { "x-time-zone": "Asia/Tokyo" },
  });
  expect(imported.ok(), await imported.text()).toBeTruthy();
  expect(await imported.json()).toMatchObject({ imported: 1, failed: 0 });

  const [back] = (await (
    await api.get(`${entryPath(workspaceId, appId)}?typeId=${copy.id}`)
  ).json()) as { data: Record<string, unknown> }[];
  const roundTripped = dataOf(back!);
  source.forEach((field, index) => {
    expect(roundTripped[target[index]!.id], kinds[index]![1]).toEqual(stored[field.id]);
  });
});
