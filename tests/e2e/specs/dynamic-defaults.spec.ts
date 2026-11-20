import { expect, test } from "./fixtures";
import { createField, dataOf, entryPath, freshApp } from "./helpers";

/**
 * Defaults that are worked out when the record is made (B89):
 * packages/plugin-sdk/src/dynamicDefaults.ts.
 *
 * The resolver has unit tests for its arithmetic. What needs a browser is the
 * part the feature is *for*: that the form opens already showing the date —
 * in the calendar of the person looking, which is not always the server's —
 * and that what is saved is what was shown. And what needs a server is that
 * a create nobody is watching gets the same default filled in.
 */

async function userIdOf(api: Awaited<ReturnType<typeof freshApp>>["api"]): Promise<string> {
  const session = (await (await api.get("/api/auth/get-session")).json()) as {
    user: { id: string };
  };
  return session.user.id;
}

test("a maker picks 'the day the record is made', and the form opens on the reader's own today", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const item = await createField(api, workspaceId, appId, tableId, "text", "Item");
  const received = await createField(api, workspaceId, appId, tableId, "date", "Received");
  const owner = await createField(api, workspaceId, appId, tableId, "userselect", "Owner");

  // Vancouver, at twenty past three in the morning UTC: the evening of the
  // day before. A form that asked the server what day it is would be wrong.
  const context = await browser.newContext({
    storageState: await api.storageState(),
    timezoneId: "America/Vancouver",
  });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}/t/${tableId}?edit=schema`);

  const drawer = page.getByTestId("edit-drawer");
  const editor = page.getByTestId("field-editor");

  await drawer
    .getByTitle(/Edit this field/)
    .filter({ hasText: "Received" })
    .click();
  // A date's default is a date somebody picks, or one of the words.
  await expect(editor.getByTestId("field-default")).toBeVisible();
  await editor.getByTestId("field-default-dynamic").selectOption("today");
  await expect(editor.getByTestId("field-default")).toHaveCount(0);
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await expect(editor).toHaveCount(0);

  await drawer
    .getByTitle(/Edit this field/)
    .filter({ hasText: "Owner" })
    .click();
  // Nobody can type a user's id, so there is no box to type one in.
  await expect(editor.getByTestId("field-default")).toHaveCount(0);
  await editor.getByTestId("field-default-dynamic").selectOption("current");
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await expect(editor).toHaveCount(0);

  await page.clock.setFixedTime(new Date("2026-03-10T03:20:00Z"));
  await page.goto(`/w/${workspaceId}/a/${appId}/t/${tableId}`);
  await page.getByRole("button", { name: "New entry" }).click();
  await expect(page.getByLabel(/^Received/)).toHaveValue("2026-03-09");
  await page.getByLabel(/^Item/).fill("Anvil");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("cell", { name: "Anvil" })).toBeVisible();

  const listed = await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`);
  const [row] = (await listed.json()) as { data: Record<string, unknown> }[];
  const saved = dataOf(row!);
  expect(saved[item.id]).toBe("Anvil");
  // What was shown, not what the server's calendar says.
  expect(saved[received.id]).toBe("2026-03-09");
  expect(saved[owner.id]).toBe(await userIdOf(api));

  await context.close();
});

/**
 * B104 — a period, which legacy defaulted to half an hour from now on every
 * new field of the kind, and which had no dynamic default here at all.
 */
test("a period can default to half an hour from now, on the quarter hour", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const item = await createField(api, workspaceId, appId, tableId, "text", "Item");
  const slot = await createField(api, workspaceId, appId, tableId, "startend", "Slot");

  const context = await browser.newContext({
    storageState: await api.storageState(),
    timezoneId: "America/Vancouver",
  });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}/t/${tableId}?edit=schema`);

  const drawer = page.getByTestId("edit-drawer");
  const editor = page.getByTestId("field-editor");
  await drawer
    .getByTitle(/Edit this field/)
    .filter({ hasText: "Slot" })
    .click();
  // Nobody can type a period, so there is no box to type one in.
  await expect(editor.getByTestId("field-default-dynamic")).toBeVisible();
  await expect(editor.getByTestId("field-default")).toHaveCount(0);
  // And it is not called a moment, which is what "now" is on a date & time.
  await expect(
    editor.getByTestId("field-default-dynamic").locator('option[value="now"]'),
  ).toHaveText("Half an hour, starting when the record is made");
  await editor.getByTestId("field-default-dynamic").selectOption("now");
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await expect(editor).toHaveCount(0);

  // Twenty past: the nearest quarter hour is a quarter past. In Vancouver
  // that is the evening before.
  await page.clock.setFixedTime(new Date("2026-03-10T03:20:00Z"));
  await page.goto(`/w/${workspaceId}/a/${appId}/t/${tableId}`);
  await page.getByRole("button", { name: "New entry" }).click();
  const ends = page.locator('input[type="datetime-local"]');
  await expect(ends.nth(0)).toHaveValue("2026-03-09T20:15");
  await expect(ends.nth(1)).toHaveValue("2026-03-09T20:45");
  await page.getByLabel(/^Item/).fill("Fitting");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("cell", { name: "Fitting" })).toBeVisible();

  const listed = await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`);
  const [row] = (await listed.json()) as { data: Record<string, unknown> }[];
  const saved = dataOf(row!);
  expect(saved[item.id]).toBe("Fitting");
  expect(saved[slot.id]).toMatchObject({
    start: "2026-03-10T03:15:00.000Z",
    end: "2026-03-10T03:45:00.000Z",
  });

  // With nobody looking, the server works out the same thing from its own clock.
  const before = Date.now();
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [item.id]: "Delivery" } },
  });
  expect(created.status(), await created.text()).toBe(201);
  const after = Date.now();
  const span = dataOf((await created.json()) as { data: Record<string, unknown> })[slot.id] as {
    start: string;
    end: string;
  };
  const start = Date.parse(span.start);
  expect(start % (15 * 60_000)).toBe(0);
  // Within the half of a quarter hour it can have been rounded by, either way.
  expect(start).toBeGreaterThan(before - 8.5 * 60_000);
  expect(start).toBeLessThan(after + 8.5 * 60_000);
  expect(Date.parse(span.end) - start).toBe(30 * 60_000);

  await context.close();
});

test("a create that leaves the field out gets the default worked out by the server", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const item = await createField(api, workspaceId, appId, tableId, "text", "Item");
  const received = await createField(api, workspaceId, appId, tableId, "date", "Received", {
    defaultValue: "today",
  });
  const due = await createField(api, workspaceId, appId, tableId, "date", "Due", {
    defaultValue: "tomorrow",
  });
  const logged = await createField(api, workspaceId, appId, tableId, "datetime", "Logged", {
    defaultValue: "now",
  });
  const owner = await createField(api, workspaceId, appId, tableId, "userselect", "Owner", {
    defaultValue: "current",
  });
  const team = await createField(api, workspaceId, appId, tableId, "userstags", "Team", {
    defaultValue: "current",
  });
  // The same word on a text field is only a word.
  const note = await createField(api, workspaceId, appId, tableId, "text", "Note", {
    defaultValue: "today",
  });

  const before = Date.now();
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [item.id]: "Anvil" } },
  });
  expect(created.status(), await created.text()).toBe(201);
  const after = Date.now();
  const saved = dataOf((await created.json()) as { data: Record<string, unknown> });

  const day = (at: number, shift = 0) =>
    new Date(at + shift * 86_400_000).toISOString().slice(0, 10);
  // Either side of the request, in case it straddled midnight UTC.
  expect([day(before), day(after)]).toContain(saved[received.id]);
  expect([day(before, 1), day(after, 1)]).toContain(saved[due.id]);
  const moment = Date.parse(String(saved[logged.id]));
  // To the minute, so up to a minute before the request began.
  expect(moment).toBeGreaterThan(before - 61_000);
  expect(moment).toBeLessThanOrEqual(after);
  const me = await userIdOf(api);
  expect(saved[owner.id]).toBe(me);
  expect(saved[team.id]).toEqual([me]);
  expect(saved[note.id]).toBe("today");

  // Said outright, a value is kept: the default is for a field left out.
  const explicit = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [item.id]: "Vice", [received.id]: "2020-02-02" } },
  });
  expect(explicit.status()).toBe(201);
  expect(dataOf((await explicit.json()) as { data: Record<string, unknown> })[received.id]).toBe(
    "2020-02-02",
  );
});

test("a default that is neither a date nor one of the words is refused when it is set", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const types = `/api/workspaces/${workspaceId}/applications/${appId}/types`;
  const refused = await api.post(types, {
    data: { parentId: tableId, kind: "date", name: "When", config: { defaultValue: "soon" } },
  });
  expect(refused.status()).toBe(400);
  // "current" is a user's word, not a date's.
  const wrongWord = await api.post(types, {
    data: { parentId: tableId, kind: "date", name: "When", config: { defaultValue: "current" } },
  });
  expect(wrongWord.status()).toBe(400);
  const accepted = await api.post(types, {
    data: { parentId: tableId, kind: "date", name: "When", config: { defaultValue: "yesterday" } },
  });
  expect(accepted.status()).toBe(201);
});
