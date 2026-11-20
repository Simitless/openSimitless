import postgres from "postgres";
import { expect, test } from "./fixtures";
import { addMember, createField, dataOf, entryPath, freshApp, oneEntryPath } from "./helpers";

/**
 * B105 — a vote field holds the tally, and each person has one vote of their
 * own beside it (apps/server/src/modules/votes.ts).
 *
 * Until this the "Vote" kind checked the tally as though it were one person's
 * vote — up, down or neither — so the second person to vote the same way left
 * the record holding a 2 that its own field refused, and the record could not
 * be edited again.
 */
const DATA_DB =
  process.env.DATA_DATABASE_URL ?? "postgres://simitless:simitless@localhost:5433/simitless_data";

async function poll(kind: "voting" | "cumulvote" = "voting") {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Proposal");
  const votes = await createField(api, workspaceId, appId, tableId, kind, "Support");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [title.id]: "A longer lunch" } },
  });
  expect(created.status(), await created.text()).toBe(201);
  const { id } = (await created.json()) as { id: string };
  const record = oneEntryPath(workspaceId, appId, tableId, id);
  const ballot = `${entryPath(workspaceId, appId)}/${id}/votes`;
  const cast = (who: typeof api, value: number) =>
    who.put(`${ballot}/${votes.id}?typeId=${tableId}`, { data: { value } });
  const tally = async () => {
    const read = await api.get(record);
    return dataOf(((await read.json()) as { entry: { data: Record<string, unknown> } }).entry)[
      votes.id
    ];
  };
  const mine = async (who: typeof api) =>
    ((await (await who.get(`${ballot}?typeId=${tableId}`)).json()) as Record<string, number>)[
      votes.id
    ];
  return { api, workspaceId, appId, tableId, id, title, votes, record, cast, tally, mine };
}

test("two people voting the same way leaves a record that can still be edited", async () => {
  const { api, workspaceId, title, record, cast, tally } = await poll();
  const colleague = await addMember(api, workspaceId, "member");

  expect((await cast(api, 1)).ok()).toBeTruthy();
  const second = await cast(colleague.api, 1);
  expect(second.ok(), await second.text()).toBeTruthy();
  expect(await second.json()).toEqual({ total: 2, myVote: 1 });
  expect(await tally()).toBe(2);

  // The fault: a 2 in a field that allowed -1, 0 and 1 failed the record's
  // own validation on the next save, of anything.
  const edited = await api.patch(record, { data: { data: { [title.id]: "A much longer lunch" } } });
  expect(edited.status(), await edited.text()).toBe(200);
  expect(await tally()).toBe(2);
});

test("each person has one vote, can change it, and can read their own back", async () => {
  const { api, workspaceId, cast, tally, mine } = await poll();
  const colleague = await addMember(api, workspaceId, "member");

  // Before anybody votes there is nothing to read back.
  expect(await mine(api)).toBeUndefined();

  await cast(api, 1);
  await cast(colleague.api, 1);
  // Voting again the same way is the same vote, not another one.
  await cast(colleague.api, 1);
  expect(await tally()).toBe(2);

  // A change of mind moves the tally by two: one taken back, one added.
  expect(await (await cast(colleague.api, -1)).json()).toEqual({ total: 0, myVote: -1 });
  expect(await mine(colleague.api)).toBe(-1);
  // And each is told their own vote, not the other's.
  expect(await mine(api)).toBe(1);

  // Taking a vote back altogether.
  expect(await (await cast(api, 0)).json()).toEqual({ total: -1, myVote: 0 });
  expect(await mine(api)).toBe(0);
});

test("a tally that was there already is voted on, not replaced", async () => {
  const { api, votes, record, cast, tally } = await poll("cumulvote");
  // Forty votes nobody here cast: an import, or an editor's correction.
  const set = await api.patch(record, { data: { data: { [votes.id]: 40 } } });
  expect(set.status(), await set.text()).toBe(200);

  expect(await (await cast(api, 1)).json()).toEqual({ total: 41, myVote: 1 });
  expect(await (await cast(api, -1)).json()).toEqual({ total: 39, myVote: -1 });
  expect(await tally()).toBe(39);
});

test("who voted is not written down where it can be read", async () => {
  const { api, workspaceId, votes, cast } = await poll();
  const session = (await (await api.get("/api/auth/get-session")).json()) as {
    user: { id: string };
  };
  await cast(api, 1);

  const sql = postgres(DATA_DB, { max: 1, onnotice: () => {} });
  try {
    const rows = await sql.unsafe(
      `SELECT * FROM "${workspaceId}".entry_votes WHERE field_id = $1`,
      [votes.id],
    );
    expect(rows).toHaveLength(1);
    const written = JSON.stringify(rows[0]);
    // Not the account, and not its id without the prefix either.
    expect(written).not.toContain(session.user.id);
    expect(written).not.toContain(session.user.id.replace(/^usr_/, ""));
    expect(rows[0]?.voter).toMatch(/^[0-9a-f]{64}$/);
  } finally {
    await sql.end({ timeout: 5 });
  }
});

test("the record's page shows the tally and which way I voted", async ({ browser }) => {
  const { api, workspaceId, appId, tableId, id, cast } = await poll();
  const colleague = await addMember(api, workspaceId, "member");
  await cast(colleague.api, 1);

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}/t/${tableId}/e/${id}`);

  const up = page.getByRole("button", { name: "Vote up" });
  const down = page.getByRole("button", { name: "Vote down" });
  const count = page.getByTestId("vote-tally");
  await expect(count).toHaveText("+1");
  await expect(up).toHaveAttribute("aria-pressed", "false");

  await up.click();
  await expect(count).toHaveText("+2");
  await expect(up).toHaveAttribute("aria-pressed", "true");

  // It is remembered: a reload still knows which way I voted.
  await page.reload();
  await expect(count).toHaveText("+2");
  await expect(up).toHaveAttribute("aria-pressed", "true");
  await expect(down).toHaveAttribute("aria-pressed", "false");

  // Pressing the one I pressed takes my vote back.
  await up.click();
  await expect(count).toHaveText("+1");
  await expect(up).toHaveAttribute("aria-pressed", "false");

  // Editing the record does not offer a way to type over the tally.
  await page.getByRole("button", { name: /^edit$/i }).click();
  await expect(page.getByRole("button", { name: "👍" })).toHaveCount(0);
  await context.close();
});
