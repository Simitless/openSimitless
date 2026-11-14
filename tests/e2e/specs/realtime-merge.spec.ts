import { expect, test } from "./fixtures";
import { addMember, createField, dataOf, entryPath, freshApp } from "./helpers";

/**
 * B44 (#12) — co-editing one record without trampling each other.
 *
 * The claim under test is threefold: two sessions editing DIFFERENT fields
 * of one record both survive (the form saves only what its session touched,
 * and the server merges per field); what one session saves appears live in
 * the other's still-open form (untouched fields reconcile from the refetch);
 * and the SAME cell refuses a second inline editor with a named chip instead
 * of letting two people type blind.
 */

async function openTable(page: import("@playwright/test").Page, url: string) {
  await page.goto(url);
  const tour = page.getByRole("button", { name: /got it/i });
  if (await tour.isVisible().catch(() => false)) await tour.click();
  await page.getByRole("button", { name: /^🗂/ }).first().click();
}

test("two forms on one record: different fields merge, and saves appear live in the open form", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const alpha = await createField(api, workspaceId, appId, tableId, "text", "Alpha");
  const beta = await createField(api, workspaceId, appId, tableId, "text", "Beta");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [alpha.id]: "a0", [beta.id]: "b0" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const entryId = ((await created.json()) as { id: string }).id;

  const url = `/w/${workspaceId}/a/${appId}`;
  const contextA = await browser.newContext({ storageState: await api.storageState() });
  const contextB = await browser.newContext({ storageState: await api.storageState() });
  const pageA = await contextA.newPage();
  const pageB = await contextB.newPage();
  await openTable(pageA, url);
  await openTable(pageB, url);

  // Both sessions unfold the record's accordion form.
  await pageA.getByRole("button", { name: /Form/ }).click();
  await pageB.getByRole("button", { name: /Form/ }).click();

  // A edits Alpha and holds the form open; B edits Beta. Each saves on its
  // own a moment later (B82) — there is no Save to press — and each sends only
  // the field its author touched.
  await pageA.getByLabel("Alpha").fill("from-A");
  await pageB.getByLabel("Beta").fill("from-B");

  // Live reconciliation: B's save reaches A's OPEN form — the untouched Beta
  // input updates; the touched Alpha keeps A's draft.
  //
  // Still under the 25s catch-up poll, so this is a claim about the realtime
  // push; the extra headroom over the original 15s is for a loaded machine,
  // where the dev server's websocket proxy delivers lumpily and this was the
  // spec that failed first — reporting suite load rather than the merge.
  await expect(pageA.getByLabel("Beta")).toHaveValue("from-B", { timeout: 20_000 });
  await expect(pageA.getByLabel("Alpha")).toHaveValue("from-A");

  // A's save. Under whole-object saves this is the moment Beta would have
  // been silently reverted to "b0" — the snapshot A's form opened with.
  await expect(pageA.getByTestId("autosave-status")).toHaveAttribute("data-state", "saved");
  await expect(pageB.getByTestId("autosave-status")).toHaveAttribute("data-state", "saved");

  const rows = (await (
    await api.get(`${entryPath(workspaceId, appId)}?typeId=${tableId}`)
  ).json()) as { id: string; data: Record<string, unknown> }[];
  const row = rows.find((candidate) => candidate.id === entryId)!;
  expect(dataOf(row)[alpha.id], "A's field survives").toBe("from-A");
  expect(dataOf(row)[beta.id], "B's field survives A's later save").toBe("from-B");

  await contextA.close();
  await contextB.close();
});

test("the same cell refuses a second inline editor, named; another row edits freely", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title", {
    inlineedit: true,
  });
  for (const value of ["first", "second"]) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [title.id]: value } },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
  }
  const colleague = await addMember(api, workspaceId, "member");

  const url = `/w/${workspaceId}/a/${appId}`;
  const ownerContext = await browser.newContext({ storageState: await api.storageState() });
  const memberContext = await browser.newContext({
    storageState: await colleague.api.storageState(),
  });
  const ownerPage = await ownerContext.newPage();
  const memberPage = await memberContext.newPage();
  await openTable(ownerPage, url);
  await openTable(memberPage, url);

  // Owner starts editing the "first" cell and stays in it (lock held).
  await ownerPage.getByRole("row", { name: /first/ }).getByTitle("Click to edit in place").click();
  await expect(ownerPage.locator("input:focus")).toBeVisible();

  // The colleague clicking the SAME cell gets the named chip, not an editor.
  await memberPage.getByRole("row", { name: /first/ }).getByTitle("Click to edit in place").click();
  await expect(memberPage.getByTestId("inline-cell-locked")).toBeVisible();
  await expect(memberPage.locator("input:focus")).toHaveCount(0);

  // A DIFFERENT row's cell is nobody's claim — the colleague edits it freely.
  await memberPage
    .getByRole("row", { name: /second/ })
    .getByTitle("Click to edit in place")
    .click();
  await memberPage.locator("input:focus").fill("second, edited");
  await memberPage.keyboard.press("Enter");
  await expect(memberPage.getByText("second, edited")).toBeVisible();

  await ownerContext.close();
  await memberContext.close();
});

/**
 * The lock-lifetime claim (review finding on this feature's first cut): a
 * DRAFTED field must stay locked for others until its save lands — not until
 * blur. Legacy could release at blur because blur was commit; a draft form's
 * blur is not, so releasing there advertised "free" while an invisible edit
 * was pending. The sequence pinned here is legacy's ordering reproduced:
 * locked while pending → committed → refreshed on the other screen → unlocked.
 */
test("a drafted field stays locked for others until its save lands, then refreshes and unlocks", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const alpha = await createField(api, workspaceId, appId, tableId, "text", "Alpha");
  const beta = await createField(api, workspaceId, appId, tableId, "text", "Beta");
  const gamma = await createField(api, workspaceId, appId, tableId, "text", "Gamma");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [alpha.id]: "a0", [beta.id]: "b0", [gamma.id]: "g0" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const colleague = await addMember(api, workspaceId, "member");

  const url = `/w/${workspaceId}/a/${appId}`;
  const ownerContext = await browser.newContext({ storageState: await api.storageState() });
  const memberContext = await browser.newContext({
    storageState: await colleague.api.storageState(),
  });
  const ownerPage = await ownerContext.newPage();
  const memberPage = await memberContext.newPage();
  await openTable(ownerPage, url);
  await openTable(memberPage, url);

  // Owner is typing in Alpha and has not left it. Since B82 an edit saves on
  // its own, so "drafted and blurred but uncommitted" — the state this test
  // was written for — now lasts only as long as the save takes; what holds a
  // field for any length of time is somebody being *in* it.
  await ownerPage.getByRole("button", { name: /Form/ }).click();
  await ownerPage.getByLabel("Alpha").fill("owner-draft");

  // The colleague's form: Alpha wears the owner's claim; Gamma — untouched
  // and unfocused — is free.
  await memberPage.getByRole("button", { name: /Form/ }).click();
  const alphaBlock = memberPage.locator("label", { hasText: "Alpha" });
  const gammaBlock = memberPage.locator("label", { hasText: "Gamma" });
  await expect(alphaBlock.getByTestId("field-locked")).toBeVisible({ timeout: 15_000 });
  await expect(gammaBlock.getByTestId("field-locked")).toHaveCount(0);

  // Owner leaves the field. The save lands before the claim is released, so
  // by the time the colleague's chip lifts, the value it was protecting is
  // already on their screen — legacy's refresh-before-unlock, reproduced.
  await ownerPage.getByLabel("Beta").click();
  await expect(alphaBlock.getByTestId("field-locked")).toHaveCount(0, { timeout: 15_000 });
  await expect(memberPage.getByLabel("Alpha")).toHaveValue("owner-draft");

  await ownerContext.close();
  await memberContext.close();
});
