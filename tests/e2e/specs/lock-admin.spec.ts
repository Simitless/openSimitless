import { expect, test } from "./fixtures";
import { addMember, createField, dataOf, entryPath, freshApp, oneEntryPath } from "./helpers";

/**
 * B47 — an admin can see who is holding what, and take a field back.
 *
 * B44 made a *drafted* field hold its claim until the editor closes, so what
 * other screens say ("free") never disagrees with what is about to happen to
 * the value. The cost is that a form left open holds its field indefinitely:
 * the claim renews every 20 seconds and the 30-second TTL never fires. This
 * is the counterweight, and the half that is easy to get wrong is the second
 * one — locks are advisory, so a release that only freed the field would let
 * the original holder's still-pending Save land on top of whoever picked the
 * field up next. That is the exact clobber B44 removed, reintroduced through
 * the admin door.
 */

async function openTable(page: import("@playwright/test").Page, url: string) {
  await page.goto(url);
  const tour = page.getByRole("button", { name: /got it/i });
  if (await tour.isVisible().catch(() => false)) await tour.click();
  await page.getByRole("button", { name: /^🗂/ }).first().click();
}

test("an admin frees a stuck field, and the holder's abandoned draft cannot land on it", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  // Required, so that a draft which empties it cannot be saved — see below.
  const alpha = await createField(api, workspaceId, appId, tableId, "text", "Alpha", {
    required: true,
  });
  const beta = await createField(api, workspaceId, appId, tableId, "text", "Beta");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [alpha.id]: "a0", [beta.id]: "b0" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const entryId = ((await created.json()) as { id: string }).id;
  const colleague = await addMember(api, workspaceId, "member");

  const url = `/w/${workspaceId}/a/${appId}`;
  const ownerContext = await browser.newContext({ storageState: await api.storageState() });
  const memberContext = await browser.newContext({
    storageState: await colleague.api.storageState(),
  });
  const ownerPage = await ownerContext.newPage();
  const memberPage = await memberContext.newPage();

  // The colleague drafts Alpha and walks away — blurred, uncommitted, and
  // (since B44) still claimed. Nothing will expire it while the tab is open.
  //
  // Since B82 an edit saves itself, so an ordinary draft does not sit there
  // uncommitted any more. The one that still does is a draft the record may
  // not have: here, a required field emptied. It cannot be saved, so it stays
  // a draft, and the claim on it stays with it.
  await openTable(memberPage, url);
  await memberPage.getByRole("button", { name: /Form/ }).click();
  await memberPage.getByLabel(/^Alpha/).fill("");
  await memberPage.getByLabel("Beta").click();

  // The admin opens "Who is working" and finds them: named, linked to the
  // record they are on, with the held field and its remaining time.
  await openTable(ownerPage, url);
  await ownerPage.getByRole("button", { name: /⚙️/ }).click();
  const panel = ownerPage.getByTestId("who-is-working");
  await panel.getByRole("button", { name: /Who is working/ }).click();
  const heldField = panel.getByTestId("held-field").filter({ hasText: "Alpha" });
  await expect(heldField).toBeVisible({ timeout: 20_000 });
  await expect(panel.getByRole("link", { name: /record/i })).toBeVisible();

  // Release it. The confirm names the field and the holder, because the
  // consequence — their unsaved change is gone — is not undoable.
  ownerPage.once("dialog", (dialog) => {
    expect(dialog.message()).toContain("Alpha");
    void dialog.accept();
  });
  await heldField.getByRole("button", { name: "Release" }).click();
  await expect(heldField).toHaveCount(0, { timeout: 20_000 });

  // The holder's screen notices, says so, and drops the draft back to what is
  // stored — a silently-kept draft is what would clobber the next editor.
  await expect(memberPage.getByTestId("revoked-notice")).toBeVisible({ timeout: 20_000 });
  await expect(memberPage.getByLabel(/^Alpha/)).toHaveValue("a0");

  // Somebody else takes the field and commits a value.
  const wrote = await api.patch(oneEntryPath(workspaceId, appId, tableId, entryId), {
    data: { data: { [alpha.id]: "taken-over" } },
  });
  expect(wrote.ok(), await wrote.text()).toBeTruthy();

  // Now the holder goes on editing the form they still have open. Alpha is no
  // longer theirs to send, so what is saved carries only what they still hold.
  await expect(memberPage.getByLabel(/^Alpha/)).toHaveValue("taken-over", { timeout: 20_000 });
  await memberPage.getByLabel("Beta").fill("still-mine");
  await expect(memberPage.getByTestId("autosave-status")).toHaveAttribute("data-state", "saved");

  const rows = (await (
    await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`)
  ).json()) as { id: string; data: Record<string, unknown> }[];
  const row = rows.find((candidate) => candidate.id === entryId)!;
  expect(dataOf(row)[alpha.id], "the released field keeps the new editor's value").toBe(
    "taken-over",
  );
  expect(dataOf(row)[beta.id], "the field they still held saves normally").toBe("still-mine");

  await ownerContext.close();
  await memberContext.close();
});

test("a member cannot force a colleague's claim off a field", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const alpha = await createField(api, workspaceId, appId, tableId, "text", "Alpha");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [alpha.id]: "a0" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const entryId = ((await created.json()) as { id: string }).id;
  const colleague = await addMember(api, workspaceId, "member");

  // The listing and the release are both `app.edit`: knowing who is editing
  // what across an app is supervision, not collaboration, and a member who
  // could break claims could break the guarantee B44 sells.
  const listing = await colleague.api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/activity`,
  );
  expect(listing.status(), await listing.text()).toBe(403);
  const forced = await colleague.api.delete(
    `/api/workspaces/${workspaceId}/applications/${appId}/entries/${entryId}/fields/${alpha.id}/lock/force?typeId=${tableId}`,
  );
  expect(forced.status(), await forced.text()).toBe(403);
});
