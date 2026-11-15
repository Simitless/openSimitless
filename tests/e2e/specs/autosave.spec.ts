import { expect, test } from "./fixtures";
import { addMember, createField, dataOf, entryPath, freshApp, oneEntryPath } from "./helpers";

/**
 * B82 — an existing record saves as it is edited.
 *
 * Legacy saved each field as it was left. The reboot had a Save button, and
 * somebody who typed into a record and navigated away had changed nothing.
 * What is worth a browser here: that the edit lands with no button pressed,
 * that a value the server would refuse is held rather than sent, that two
 * people in one record still both win, and that a new record did NOT start
 * saving itself — which is the half of this decided against.
 */

async function ticket() {
  const app = await freshApp();
  const { api, workspaceId, appId, tableId } = app;
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title", {
    required: true,
  });
  const owner = await createField(api, workspaceId, appId, tableId, "text", "Owner");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [title.id]: "Leaking tap", [owner.id]: "ana" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id: entryId } = (await created.json()) as { id: string };
  // The one-record endpoint wraps the row with what its cells refer to.
  const stored = async () => {
    const body = (await (
      await api.get(oneEntryPath(workspaceId, appId, tableId, entryId))
    ).json()) as { entry: { data: Record<string, unknown> } };
    return dataOf(body.entry);
  };
  const page = `/w/${workspaceId}/a/${appId}/t/${tableId}/e/${entryId}`;
  return { ...app, title, owner, entryId, stored, page };
}

test("an edit to a record is stored with no Save pressed, and there is no Save to press", async ({
  browser,
}) => {
  const { api, title, owner, stored, page: path } = await ticket();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(path);
  await page.getByRole("button", { name: "Edit", exact: true }).click();

  const status = page.getByTestId("autosave-status");
  await expect(page.getByRole("button", { name: "Save", exact: true })).toHaveCount(0);
  await expect(status).toHaveAttribute("data-state", "idle");

  // A pause in typing is enough.
  await page.getByLabel(/^Owner/).fill("bo");
  await expect(status).toHaveAttribute("data-state", "saved");
  await expect.poll(async () => (await stored())[owner.id]).toBe("bo");

  // Leaving a field saves it at once, without waiting out the pause.
  await page.getByLabel(/^Title/).fill("Leaking tap, kitchen");
  await page.getByLabel(/^Title/).press("Tab");
  await expect.poll(async () => (await stored())[title.id]).toBe("Leaking tap, kitchen");

  // Done closes the form; what it shows afterwards is what was stored.
  await page.getByTestId("autosave-done").click();
  await expect(page.getByTestId("autosave-status")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Leaking tap, kitchen" })).toBeVisible();

  await context.close();
});

test("a value the record may not have is held on the form, not sent", async ({ browser }) => {
  const { api, title, stored, page: path } = await ticket();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(path);
  await page.getByRole("button", { name: "Edit", exact: true }).click();

  // Title is required. Emptying it must not empty the record.
  await page.getByLabel(/^Title/).fill("");
  await page.getByLabel(/^Title/).press("Tab");
  await expect(page.getByTestId("local-field-error")).toBeVisible();
  await expect(page.getByTestId("autosave-status")).not.toHaveAttribute("data-state", "saved");
  expect((await stored())[title.id]).toBe("Leaking tap");

  // Filled again, it goes.
  await page.getByLabel(/^Title/).fill("Dripping tap");
  await expect(page.getByTestId("autosave-status")).toHaveAttribute("data-state", "saved");
  await expect.poll(async () => (await stored())[title.id]).toBe("Dripping tap");

  await context.close();
});

test("two people in one record each keep the field they changed", async ({ browser }) => {
  const { api, workspaceId, title, owner, stored, page: path } = await ticket();
  const colleague = await addMember(api, workspaceId, "member");

  const first = await browser.newContext({ storageState: await api.storageState() });
  const second = await browser.newContext({ storageState: await colleague.api.storageState() });
  const mine = await first.newPage();
  const theirs = await second.newPage();
  for (const page of [mine, theirs]) {
    await page.goto(path);
    await page.getByRole("button", { name: "Edit", exact: true }).click();
  }

  await mine.getByLabel(/^Title/).fill("Tap replaced");
  await theirs.getByLabel(/^Owner/).fill("cy");
  await expect(mine.getByTestId("autosave-status")).toHaveAttribute("data-state", "saved");
  await expect(theirs.getByTestId("autosave-status")).toHaveAttribute("data-state", "saved");

  // Each save carried only the field its author touched, so neither took the
  // other's back to what the form opened with.
  await expect
    .poll(async () => await stored())
    .toMatchObject({
      [title.id]: "Tap replaced",
      [owner.id]: "cy",
    });
  // …and each form shows the other's change without being reopened.
  await expect(mine.getByLabel(/^Owner/)).toHaveValue("cy");
  await expect(theirs.getByLabel(/^Title/)).toHaveValue("Tap replaced");

  await first.close();
  await second.close();
});

test("an edit made with no connection is kept, said, and sent when there is one", async ({
  browser,
}) => {
  const { api, owner, stored, page: path } = await ticket();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(path);
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  // Let the form settle before the network goes: the field's lock is taken on
  // focus, and that request failing is not what this test is about.
  await expect(page.getByTestId("autosave-status")).toHaveAttribute("data-state", "idle");

  await context.setOffline(true);
  await page.getByLabel(/^Owner/).fill("di");
  await expect(page.getByTestId("autosave-status")).toHaveAttribute("data-state", "failed");
  await expect(page.getByLabel(/^Owner/)).toHaveValue("di");

  await context.setOffline(false);
  await expect(page.getByTestId("autosave-status")).toHaveAttribute("data-state", "saved");
  await expect.poll(async () => (await stored())[owner.id]).toBe("di");

  await context.close();
});

test("a new record does not save itself", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await ticket();
  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}/t/${tableId}`);
  await page.getByRole("button", { name: "New entry" }).click();

  await page.getByLabel(/^Title/).fill("Half a thought");
  await page.getByLabel(/^Title/).press("Tab");
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeVisible();
  await expect(page.getByTestId("autosave-status")).toHaveCount(0);
  // Long enough for an autosave to have happened, had there been one.
  await page.waitForTimeout(1500);
  const rows = (await (
    await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`)
  ).json()) as unknown[];
  expect(rows.length, "only the record the test made — nothing was created by typing").toBe(1);

  await context.close();
});

test("a record edited from a card view saves as it goes, and sends only what was touched", async ({
  browser,
}) => {
  // The edit form of the non-table views was the last one that sent the whole
  // record on Save — so a colleague's change to another field, made while the
  // form was open, was put back to what the form had opened with.
  const { api, workspaceId, appId, tableId, title, owner, entryId, stored } = await ticket();
  const perspective = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives`,
    { data: { typeId: tableId, name: "Cards", viewKind: "cards", config: {} } },
  );
  expect(perspective.ok(), await perspective.text()).toBeTruthy();
  const { id: perspectiveId } = (await perspective.json()) as { id: string };

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}/t/${tableId}?ppv=${perspectiveId}`);
  await page.getByRole("button", { name: "Edit", exact: true }).first().click();
  await expect(page.getByTestId("autosave-status")).toHaveAttribute("data-state", "idle");

  // Somebody else changes Owner while this form is open…
  const wrote = await api.patch(oneEntryPath(workspaceId, appId, tableId, entryId), {
    data: { data: { [owner.id]: "elsewhere" } },
  });
  expect(wrote.ok(), await wrote.text()).toBeTruthy();

  // …and this form changes Title only.
  await page.getByLabel(/^Title/).fill("Tap, from a card");
  await expect(page.getByTestId("autosave-status")).toHaveAttribute("data-state", "saved");

  await expect
    .poll(async () => await stored())
    .toMatchObject({
      [title.id]: "Tap, from a card",
      [owner.id]: "elsewhere",
    });

  await context.close();
});
