import { expect, test } from "./fixtures";
import { createField, dataOf, entryPath, freshApp, oneEntryPath } from "./helpers";

/**
 * Edits to one record that arrive at the same moment (B93).
 *
 * An edit says which fields it changes, and the server merges them into the
 * record. Autosave (B82) leans on that: two people in one record each send
 * the field they touched, and both are kept. That is only true if the merge
 * is against the record as it is when the write lands, not as it was when the
 * request arrived — and for the few milliseconds in between, it was not. Two
 * edits that overlapped each wrote back the other's field as they had read
 * it, and the later one won entirely.
 *
 * `autosave.spec.ts` has the two-people case in a browser, where the overlap
 * happens about one run in a thousand. Here it is made to happen.
 */

test("edits to different fields of one record, sent at once, are all kept", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const names = ["Title", "Owner", "Room", "Phone", "Notes", "Status", "Colour", "Size"];
  const fields = [];
  for (const name of names) {
    fields.push(await createField(api, workspaceId, appId, tableId, "text", name));
  }
  const created = await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: tableId,
      data: Object.fromEntries(fields.map((field) => [field.id, "before"])),
    },
  });
  expect(created.status(), await created.text()).toBe(201);
  const { id } = (await created.json()) as { id: string };
  const record = oneEntryPath(workspaceId, appId, tableId, id);

  // Several rounds: one overlap is likely, not certain, and the point is
  // that none of them loses anything.
  for (let round = 0; round < 5; round += 1) {
    const answers = await Promise.all(
      fields.map((field) =>
        api.patch(record, { data: { data: { [field.id]: `round ${round}` } } }),
      ),
    );
    for (const answer of answers) expect(answer.status(), await answer.text()).toBe(200);

    // The one-record endpoint wraps the row with what its cells refer to.
    const body = (await (await api.get(record)).json()) as {
      entry: { data: Record<string, unknown> };
    };
    const stored = dataOf(body.entry);
    expect(stored, `round ${round}`).toEqual(
      Object.fromEntries(fields.map((field) => [field.id, `round ${round}`])),
    );
  }
});
