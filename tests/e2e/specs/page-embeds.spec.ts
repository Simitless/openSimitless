import { expect, test } from "./fixtures";
import { createField, createTable, entryPath, freshApp, oneEntryPath } from "./helpers";

/**
 * M60 P2 — live data inside a page's prose.
 *
 * Three things are worth a browser. That an embed **renders** — a table is not
 * a screenshot of a table, so "the row is on screen" is the only proof. That it
 * **survives the round trip** through the server's sanitiser, which is where an
 * embed either persists or quietly disappears. And that a **forged** one does
 * neither: the id in a page body is authored HTML, and the whole security
 * argument rests on it being resolved rather than trusted.
 */

/** The page type is created on demand by the sidebar's "New page" form. */
async function newPage(page: import("@playwright/test").Page, title: string) {
  await page.getByPlaceholder("New page").fill(title);
  await page.getByPlaceholder("New page").press("Enter");
  await expect(page).toHaveURL(/\/pages\//);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
}

/** The page type and its two built-in fields, once one page exists. */
async function pageFields(
  api: import("@playwright/test").APIRequestContext,
  workspaceId: string,
  appId: string,
) {
  const types = (await (
    await api.get(`/api/workspaces/${workspaceId}/applications/${appId}/types`)
  ).json()) as { id: string; kind: string; parentId: string | null }[];
  const pageType = types.find((node) => node.kind === "page" && node.parentId === null)!;
  return {
    pageTypeId: pageType.id,
    titleFieldId: types.find((n) => n.parentId === pageType.id && n.kind === "text")!.id,
    bodyFieldId: types.find((n) => n.parentId === pageType.id && n.kind === "richtext")!.id,
  };
}

test("a table embedded in a page renders its rows, and survives a save", async ({ browser }) => {
  const { api, workspaceId, appId } = await freshApp();
  const table = await createTable(api, workspaceId, appId, "Widgets");
  const title = await createField(api, workspaceId, appId, table.id, "text", "Title");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: table.id, data: { [title.id]: "Sprocket" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}`);
  await newPage(page, "Handbook");

  // The picker only appears where there is a host and something to insert —
  // which is the point of it living behind a context rather than in the field.
  const picker = page.getByTestId("embed-picker");
  await expect(picker).toBeVisible();
  await picker.selectOption({ label: "▦ Widgets" });

  // Rendered, not described: the row itself is on screen inside the body.
  await expect(page.getByText("Sprocket")).toBeVisible();

  // No Save: a page saves as it is edited (B82), an inserted embed included.
  await expect(page.getByTestId("autosave-status")).toHaveAttribute("data-state", "saved");

  // What the *server* kept is the claim worth making, and the screen cannot
  // make it: a collaborative body renders from its Yjs room, which survives a
  // reload whether or not the sanitiser kept anything. So read the record back
  // over the API — an embed the sanitiser stripped is absent here even though
  // the editor would still be showing it.
  const pageId = page.url().split("/pages/")[1]!.split("?")[0]!;
  const { pageTypeId, bodyFieldId } = await pageFields(api, workspaceId, appId);
  await expect
    .poll(async () => {
      const read = await api.get(oneEntryPath(workspaceId, appId, pageTypeId, pageId));
      const body = (await read.json()) as {
        entry: { data: Record<string, { value?: string }> };
      };
      return body.entry.data[bodyFieldId]?.value ?? "";
    })
    .toContain(`<div data-embed="table" data-embed-id="${table.id}"></div>`);

  await context.close();
});

test("an ordinary rich-text field offers no embeds", async ({ browser }) => {
  // The host wraps the page form only. A richtext column in a table must
  // behave exactly as it did before this feature existed.
  const { api, workspaceId, appId } = await freshApp();
  const table = await createTable(api, workspaceId, appId, "Notes");
  await createField(api, workspaceId, appId, table.id, "richtext", "Body");

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}`);
  await page.getByRole("button", { name: /got it/i }).click();
  await page.getByRole("navigation").getByRole("button", { name: /Notes/ }).click();
  await page.getByRole("button", { name: "New entry" }).click();
  // The editor itself is there — this is the same `richtext` Input, mounted —
  // but with no host above it, it offers nothing to embed.
  await expect(page.getByRole("button", { name: "B", exact: true })).toBeVisible();
  await expect(page.getByTestId("embed-picker")).toHaveCount(0);

  await context.close();
});

test("a body naming another app's table renders a refusal, not the table", async ({ browser }) => {
  // The scenario the resolve check exists for: a page body that arrived from
  // somewhere else — a marketplace install, an export, a hand-written PATCH —
  // carrying an id that is real, but not this app's to render.
  const { api, workspaceId, appId } = await freshApp();
  const other = await freshApp();
  const secret = await createTable(other.api, other.workspaceId, other.appId, "Salaries");
  const secretField = await createField(
    other.api,
    other.workspaceId,
    other.appId,
    secret.id,
    "text",
    "Amount",
  );
  const row = await other.api.post(entryPath(other.workspaceId, other.appId), {
    data: { typeId: secret.id, data: { [secretField.id]: "999999" } },
  });
  expect(row.ok(), await row.text()).toBeTruthy();

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}`);
  // One page through the UI, only to bring the `page` type into existence.
  await newPage(page, "Handbook");
  const { pageTypeId, titleFieldId, bodyFieldId } = await pageFields(api, workspaceId, appId);

  // The forged page is created entirely through the API and opened for the
  // first time below. That ordering is the test: a body written straight to
  // storage renders from storage, where a page whose editor has already run
  // would render from its collaborative room instead.
  const forged = await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: pageTypeId,
      data: {
        [titleFieldId]: "Costs",
        [bodyFieldId]: `<p>Team costs</p><div data-embed="table" data-embed-id="${secret.id}"></div>`,
      },
    },
  });
  expect(forged.ok(), await forged.text()).toBeTruthy();
  const forgedPage = (await forged.json()) as {
    id: string;
    data: Record<string, { value: string }>;
  };
  // The sanitiser keeps it: it is structurally a valid embed, and the
  // sanitiser's job is shape, not authorisation. The refusal below therefore
  // has to be the host's decision rather than an accident of the write.
  expect(forgedPage.data[bodyFieldId]?.value).toContain(`data-embed-id="${secret.id}"`);

  await page.goto(`/w/${workspaceId}/a/${appId}/pages/${forgedPage.id}`);
  await expect(page.getByRole("heading", { name: "Costs" })).toBeVisible();
  await expect(page.getByText("Team costs")).toBeVisible();
  await expect(page.getByText("not available here")).toBeVisible();
  await expect(page.getByText("999999")).toHaveCount(0);

  await context.close();
});

test("a malformed embed never reaches storage", async () => {
  // The sanitiser's own cases are unit-tested; this one proves the write path
  // actually runs them, on the ordinary richtext column rather than a page —
  // it is the same field type and the same door.
  const { api, workspaceId, appId } = await freshApp();
  const table = await createTable(api, workspaceId, appId, "Notes");
  const body = await createField(api, workspaceId, appId, table.id, "richtext", "Body");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: table.id,
      data: {
        [body.id]:
          `<p>keep</p><div data-embed="table" data-embed-id="not-an-id"></div>` +
          `<div data-embed="workflow" data-embed-id="typ_01j0000000000000000000000a"></div>`,
      },
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const stored = (await created.json()) as { data: Record<string, { value: string }> };
  expect(stored.data[body.id]?.value).toBe("<p>keep</p>");
});
