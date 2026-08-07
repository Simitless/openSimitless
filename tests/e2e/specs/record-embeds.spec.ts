import { type APIRequestContext, expect, test } from "@playwright/test";
import { createField, entryPath, freshApp } from "./helpers";

/**
 * M60 P3 — embedding one record in a page.
 *
 * Deferred from P1 for two reasons, both real. A record needs a **picker**,
 * because it is the one embeddable thing that cannot be a list: a table has a
 * handful of perspectives and as many records as it has records. And since
 * M61 gave every type its own table, a row id alone names nothing findable —
 * so a record embed carries its table as well, which is a change to the
 * stored shape rather than a new option in an existing menu.
 */

async function makePage(
  api: APIRequestContext,
  workspaceId: string,
  appId: string,
  title: string,
  body: string,
): Promise<string> {
  const typesOf = async () =>
    (await (
      await api.get(`/api/workspaces/${workspaceId}/applications/${appId}/types`)
    ).json()) as { id: string; kind: string; parentId: string | null }[];
  let types = await typesOf();
  if (!types.some((node) => node.kind === "page" && node.parentId === null)) {
    const made = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/types`, {
      data: { kind: "page", name: "Pages" },
    });
    expect(made.ok(), await made.text()).toBeTruthy();
    types = await typesOf();
  }
  const pageType = types.find((node) => node.kind === "page" && node.parentId === null);
  const titleField = types.find((n) => n.parentId === pageType?.id && n.kind === "text");
  const bodyField = types.find((n) => n.parentId === pageType?.id && n.kind === "richtext");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: pageType?.id, data: { [titleField!.id]: title, [bodyField!.id]: body } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  return ((await created.json()) as { id: string }).id;
}

test("a record embed renders the record, and survives the sanitiser", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [title.id]: "Order 4711" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id: entryId } = (await created.json()) as { id: string };

  // Written straight through the API, which is also the case that matters:
  // this is the shape the sanitiser has to accept and store unchanged.
  const pageId = await makePage(
    api,
    workspaceId,
    appId,
    "Runbook",
    `<p>See:</p><div data-embed="record" data-embed-id="${entryId}" data-embed-type="${tableId}"></div>`,
  );

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}/pages/${pageId}`);

  const embed = page.getByTestId("record-embed");
  await expect(embed).toBeVisible();
  await expect(embed).toContainText("Order 4711");
  // Compact by design — a way through to the record, not the record's screen.
  await expect(embed.getByRole("link", { name: /Open the record/ })).toBeVisible();

  await context.close();
});

test("a record embed with no table is dropped rather than stored", async () => {
  // A row id alone names nothing findable since M61, so this is not a
  // repairable embed but an unanswerable one.
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [title.id]: "Order 4711" } },
  });
  const { id: entryId } = (await created.json()) as { id: string };

  const pageId = await makePage(
    api,
    workspaceId,
    appId,
    "Broken",
    `<p>Before</p><div data-embed="record" data-embed-id="${entryId}"></div>`,
  );

  const types = (await (
    await api.get(`/api/workspaces/${workspaceId}/applications/${appId}/types`)
  ).json()) as { id: string; kind: string; parentId: string | null }[];
  const pageType = types.find((node) => node.kind === "page" && node.parentId === null);
  const bodyField = types.find((n) => n.parentId === pageType?.id && n.kind === "richtext");
  const stored = await api.get(
    `/api/workspaces/${workspaceId}/applications/${appId}/entries/${pageId}?typeId=${pageType?.id}`,
  );
  const { entry } = (await stored.json()) as { entry: { data: Record<string, unknown> } };
  const body = entry.data[bodyField!.id];
  const text =
    typeof body === "object" && body && "value" in body
      ? (body as { value: string }).value
      : String(body);

  expect(text, "the prose around it survives").toContain("Before");
  expect(text, "the unanswerable embed does not").not.toContain("data-embed");
});

test("the record picker offers records this app can see", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Title");
  for (const name of ["Findable Widget", "Other Thing"]) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: { typeId: tableId, data: { [title.id]: name } },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
  }
  const pageId = await makePage(api, workspaceId, appId, "Runbook", "<p>Notes</p>");

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}/pages/${pageId}`);

  // The record control is separate from the ＋ Embed… dropdown precisely
  // because records cannot be listed — it is a query box.
  const search = page.getByTestId("record-embed-search");
  await expect(search).toBeVisible();
  await search.fill("Findable");

  const results = page.getByTestId("record-embed-results");
  await expect(results.getByRole("button", { name: /Findable Widget/ })).toBeVisible();
  await results.getByRole("button", { name: /Findable Widget/ }).click();

  // Picking inserts the embed, which resolves straight away.
  await expect(page.getByTestId("record-embed")).toContainText("Findable Widget");

  await context.close();
});
