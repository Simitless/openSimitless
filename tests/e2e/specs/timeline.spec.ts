import type { APIRequestContext } from "@playwright/test";
import { expect, test } from "./fixtures";
import { addMember, createField, createTable, entryPath, freshApp } from "./helpers";

/**
 * B168 — a record's timeline: its changes, comments, emails and the records
 * that belong to it, in date order and only as far as the reader may see.
 */
type Item = {
  id: string;
  kind: string;
  at: string;
  action?: string;
  body?: string;
  label?: string;
  status?: string;
  dayOnly?: boolean;
  by?: { kind: string };
  message?: { to: string; subject: string; body: string } | null;
  changes?: { field: string; from?: string; to?: string }[];
};

async function customer() {
  const app = await freshApp();
  const { api, workspaceId, appId, tableId } = app;
  const field = (table: string, kind: string, name: string, config = {}) =>
    createField(api, workspaceId, appId, table, kind, name, config).then(({ id }) => id);
  const name = await field(tableId, "text", "Name");
  const mail = await field(tableId, "email", "Email");
  const secret = await field(tableId, "text", "Margin", { acl: { read: "admin" } });
  const calls = (await createTable(api, workspaceId, appId, "Calls")).id;
  const about = await field(calls, "text", "About");
  const metOn = await field(calls, "date", "Met on");
  const who = await field(calls, "objectselect", "Customer", { targetTypeId: tableId });
  const base = entryPath(workspaceId, appId);
  const add = async (typeId: string, data: Record<string, unknown>) => {
    const made = await api.post(base, { data: { typeId, data } });
    expect(made.status(), await made.text()).toBe(201);
    return ((await made.json()) as { id: string }).id;
  };
  const configure = async (typeId: string, config: Record<string, unknown>) => {
    const res = await api.patch(
      `/api/workspaces/${workspaceId}/applications/${appId}/types/${typeId}`,
      { data: { config } },
    );
    expect(res.ok(), await res.text()).toBeTruthy();
  };
  const id = await add(tableId, { [name]: "Acme", [mail]: "acme@example.test", [secret]: "low" });
  const edit = async (data: Record<string, unknown>) => {
    const res = await api.patch(`${base}/${id}?typeId=${tableId}`, {
      data: { typeId: tableId, data },
    });
    expect(res.ok(), await res.text()).toBeTruthy();
  };
  const read = (by: APIRequestContext = api, query = "") =>
    by.get(`${base}/${id}/timeline?typeId=${tableId}${query}`);
  const page = async (by?: APIRequestContext, query?: string) => {
    const res = await read(by, query);
    expect(res.status(), await res.text()).toBe(200);
    return (await res.json()) as { items: Item[]; next: string | null };
  };
  const email = (subject: string, body: string) =>
    api.post(`${base}/email`, {
      data: { typeId: tableId, ids: [id], emailFieldId: mail, subject, body },
    });
  const comment = (body: string) =>
    api.post(`${base}/${id}/comments`, { data: { typeId: tableId, body } });
  return {
    ...app,
    ...{ base, name, mail, secret, calls, about, metOn, who, id },
    ...{ add, configure, edit, read, page, email, comment },
  };
}

test("everything about a record, newest first", async () => {
  const t = await customer();
  await t.edit({ [t.name]: "Acme Ltd" });
  // The trail is written behind the answer.
  await expect
    .poll(async () => (await t.page(undefined, "&kinds=change")).items.map((i) => i.action))
    .toEqual(["updated", "created"]);
  await t.comment("Rang twice");
  expect(await (await t.email(`Offer for {{${t.name}}}`, "Hello")).json()).toMatchObject({
    sent: 1,
  });
  await t.configure(t.calls, { timelineDate: t.metOn });
  await t.add(t.calls, { [t.about]: "Kick-off", [t.who]: t.id, [t.metOn]: "2020-03-04" });
  await t.add(t.calls, { [t.about]: "Undated", [t.who]: t.id });
  await t.add(t.calls, { [t.about]: "Somebody else's" });

  const { items, next } = await t.page();
  expect(next).toBeNull();
  // Added last, and it happened first.
  expect(items.map((i) => [i.kind, i.label ?? i.body ?? i.message?.subject ?? i.action])).toEqual([
    ["related", "Undated"],
    ["email", "Offer for Acme Ltd"],
    ["comment", "Rang twice"],
    ["change", "updated"],
    ["change", "created"],
    ["related", "Kick-off"],
  ]);
  expect(items[3]!.changes).toEqual([{ field: "Name", from: "Acme", to: "Acme Ltd" }]);
  // No mail server here, and the record says so rather than "sent".
  expect(items[1]).toMatchObject({ status: "logged", message: { to: "acme@example.test" } });
  expect(items[5]).toMatchObject({ at: "2020-03-04T00:00:00.000Z", dayOnly: true });

  await t.configure(t.calls, { timelineDate: "never" });
  expect((await t.page(undefined, "&kinds=related")).items).toEqual([]);
});

test("pages neither repeat nor lose what shares a time", async () => {
  const t = await customer();
  await t.configure(t.calls, { timelineDate: t.metOn });
  const made = await Promise.all(
    Array.from({ length: 65 }, (_, n) =>
      t.add(t.calls, { [t.about]: `Call ${n}`, [t.who]: t.id, [t.metOn]: "2020-03-04" }),
    ),
  );
  const seen: string[] = [];
  let before = "";
  let pages = 0;
  do {
    const { items, next } = await t.page(
      undefined,
      before && `&before=${encodeURIComponent(before)}`,
    );
    seen.push(...items.filter((i) => i.kind === "related").map((i) => i.id));
    before = next ?? "";
    pages++;
  } while (before && pages < 10);
  expect(pages).toBe(3);
  expect(seen.length).toBe(65);
  expect(new Set(seen)).toEqual(new Set(made));
});

test("a reader sees no more here than on the screens it gathers", async () => {
  const t = await customer();
  await t.edit({ [t.secret]: "high", [t.name]: "Acme Ltd" });
  await t.email("Terms", `Our margin is {{${t.secret}}}`);
  await t.add(t.calls, { [t.about]: "Private call", [t.who]: t.id });
  await expect
    .poll(async () => (await t.page()).items.filter((i) => i.kind === "change").length)
    .toBe(2);
  const mine = await t.page();
  expect(mine.items.find((i) => i.action === "updated")!.changes).toHaveLength(2);
  expect(mine.items.find((i) => i.kind === "email")!.message!.body).toBe("Our margin is high");

  const member = (await addMember(t.api, t.workspaceId, "member")).api;
  const theirs = await t.page(member);
  expect(theirs.items.find((i) => i.action === "updated")!.changes).toEqual([
    { field: "Name", from: "Acme", to: "Acme Ltd" },
  ]);
  expect(theirs.items.find((i) => i.kind === "email")).toMatchObject({ message: null });
  expect(JSON.stringify(theirs)).not.toContain("high");
  expect(theirs.items.some((i) => i.label === "Private call")).toBe(true);

  await t.configure(t.calls, { rowLevel: { read: true } });
  expect((await t.page(member)).items.some((i) => i.kind === "related")).toBe(false);
  await t.configure(t.calls, { acl: { read: "admin" } });
  expect((await t.page(member)).items.some((i) => i.kind === "related")).toBe(false);
  expect((await t.page()).items.some((i) => i.kind === "related")).toBe(true);

  await t.configure(t.tableId, { rowLevel: { read: true } });
  expect((await t.read(member)).status()).toBe(403);
});

test("the record page shows it, filters it and remembers it is open", async ({ browser }) => {
  const t = await customer();
  await t.add(t.calls, { [t.about]: "Kick-off", [t.who]: t.id });
  const context = await browser.newContext({ storageState: await t.api.storageState() });
  const page = await context.newPage();
  const url = `/w/${t.workspaceId}/a/${t.appId}/t/${t.tableId}/e/${t.id}`;
  await page.goto(url);
  const timeline = page.getByTestId("timeline");
  await timeline.getByRole("button", { name: "Timeline" }).click();
  await expect(timeline.getByTestId("timeline-related")).toContainText("Calls: Kick-off");
  await expect(timeline.getByTestId("timeline-change")).toContainText("Record created");

  // A comment written below shows above without a reload.
  await page.getByTestId("comments").getByRole("textbox").first().fill("Rang twice");
  await page.getByTestId("comments").getByRole("button", { name: "Comment" }).click();
  await expect(timeline.getByTestId("timeline-comment")).toContainText("Rang twice");

  await timeline.getByRole("button", { name: "Comments" }).click();
  await expect(timeline.getByTestId("timeline-related")).toHaveCount(0);
  await expect(timeline.getByTestId("timeline-comment")).toHaveCount(1);

  await page.reload();
  await expect(timeline.getByTestId("timeline-comment")).toContainText("Rang twice");
  await context.close();
});
