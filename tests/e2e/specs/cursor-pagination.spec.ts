import { expect, test } from "@playwright/test";
import { createField, entryPath, freshApp } from "./helpers";

/**
 * Cursor pagination has exactly one correctness property, and it is easy to
 * miss by inspection: walking with cursors must visit every matching row
 * exactly once, in the same order offset paging would. A keyset predicate that
 * is off by one boundary either repeats rows or drops them, and a dropped row
 * is invisible — the page still looks full and plausible.
 *
 * So these tests do not check the SQL. They walk a table both ways and compare
 * the two sequences.
 */

/** Every page of a cursor walk, concatenated. */
async function walkWithCursor(
  api: Awaited<ReturnType<typeof freshApp>>["api"],
  base: string,
  pageSize: number,
): Promise<string[]> {
  const ids: string[] = [];
  let cursor: string | null = null;
  // Bounded so a bug that never advances fails the test instead of hanging it.
  for (let page = 0; page < 50; page++) {
    const url: string = `${base}&limit=${pageSize}&resolve=refs${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
    const response = await api.get(url);
    expect(response.ok(), await response.text()).toBeTruthy();
    const body = (await response.json()) as {
      entries: { id: string }[];
      nextCursor: string | null;
    };
    ids.push(...body.entries.map((entry) => entry.id));
    if (!body.nextCursor) return ids;
    cursor = body.nextCursor;
  }
  throw new Error("cursor walk did not terminate");
}

/** Every page of an offset walk, concatenated — the reference sequence. */
async function walkWithOffset(
  api: Awaited<ReturnType<typeof freshApp>>["api"],
  base: string,
  pageSize: number,
  total: number,
): Promise<string[]> {
  const ids: string[] = [];
  for (let offset = 0; offset < total; offset += pageSize) {
    const response = await api.get(`${base}&limit=${pageSize}&offset=${offset}`);
    expect(response.ok()).toBeTruthy();
    const rows = (await response.json()) as { id: string }[];
    ids.push(...rows.map((row) => row.id));
  }
  return ids;
}

test("a cursor walk visits every row exactly once, in offset order", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const score = await createField(api, workspaceId, appId, tableId, "number", "Score");
  const path = entryPath(workspaceId, appId);

  // 23 rows over 7 pages of 4 — deliberately not a multiple, so the last page
  // is short and the walk has to stop there rather than loop.
  const COUNT = 23;
  for (let index = 0; index < COUNT; index++) {
    const response = await api.post(path, {
      data: {
        typeId: tableId,
        data: { [name.id]: `row-${String(index).padStart(2, "0")}`, [score.id]: index % 5 },
      },
    });
    expect(response.status()).toBe(201);
  }

  const base = `${path}?typeId=${tableId}`;
  const reference = await walkWithOffset(api, base, 4, COUNT);
  expect(reference.length).toBe(COUNT);

  const walked = await walkWithCursor(api, base, 4);
  expect(walked).toEqual(reference);
  expect(new Set(walked).size, "no row visited twice").toBe(COUNT);
});

test("ties on the sorted field do not repeat or drop rows across a page boundary", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const status = await createField(api, workspaceId, appId, tableId, "text", "Status");
  const path = entryPath(workspaceId, appId);

  // Every row shares one of three values, so the sort key alone cannot order
  // them and a page boundary lands in the middle of a tie group. This is the
  // case that breaks a naive `WHERE key > last` predicate.
  const VALUES = ["paid", "due", "paid", "due", "paid", "due", "paid", "due", "due", "paid"];
  for (const value of VALUES) {
    const response = await api.post(path, {
      data: { typeId: tableId, data: { [status.id]: value } },
    });
    expect(response.status()).toBe(201);
  }

  const sort = encodeURIComponent(JSON.stringify([{ fieldId: status.id, dir: 1 }]));
  const base = `${path}?typeId=${tableId}&sort=${sort}`;
  const reference = await walkWithOffset(api, base, 3, VALUES.length);
  const walked = await walkWithCursor(api, base, 3);

  expect(walked).toEqual(reference);
  expect(new Set(walked).size).toBe(VALUES.length);
});

test("rows missing the sorted field sort last and still page correctly", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const note = await createField(api, workspaceId, appId, tableId, "text", "Note");
  const path = entryPath(workspaceId, appId);

  // Half the rows have no value at all for the sort field — the ordinary state
  // of a JSONB column, and the reason every key is NULLS LAST.
  for (let index = 0; index < 8; index++) {
    const data = index % 2 === 0 ? { [note.id]: `note-${index}` } : {};
    const response = await api.post(path, { data: { typeId: tableId, data } });
    expect(response.status()).toBe(201);
  }

  const sort = encodeURIComponent(JSON.stringify([{ fieldId: note.id, dir: 1 }]));
  const base = `${path}?typeId=${tableId}&sort=${sort}`;
  const reference = await walkWithOffset(api, base, 3, 8);
  const walked = await walkWithCursor(api, base, 3);

  expect(walked).toEqual(reference);
  expect(new Set(walked).size).toBe(8);
});

test("a cursor from one sort is refused under another", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const name = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const path = entryPath(workspaceId, appId);
  for (let index = 0; index < 4; index++) {
    await api.post(path, { data: { typeId: tableId, data: { [name.id]: `n-${index}` } } });
  }

  const sort = encodeURIComponent(JSON.stringify([{ fieldId: name.id, dir: 1 }]));
  const sorted = await api.get(`${path}?typeId=${tableId}&sort=${sort}&limit=2&resolve=refs`);
  const { nextCursor } = (await sorted.json()) as { nextCursor: string | null };
  expect(nextCursor, "a full page should offer a cursor").toBeTruthy();

  // Replaying it without the sort would silently return a wrong slice, which
  // is the kind of bug that gets reported as "records are missing".
  const replayed = await api.get(
    `${path}?typeId=${tableId}&limit=2&cursor=${encodeURIComponent(nextCursor!)}`,
  );
  expect(replayed.status()).toBe(400);
});
