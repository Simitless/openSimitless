import { type APIRequestContext, expect, test } from "@playwright/test";
import { createField, entryPath, freshApp } from "./helpers";

/**
 * B32 — the folder view, as legacy actually had it.
 *
 * It had been a tree with a 📁 for an icon: the right name on a different
 * feature. Legacy's `folder.html` renders one tile per record showing that
 * record's file — an image thumbnail when it is an image, a format icon when
 * it is not — with no child expansion anywhere in it.
 *
 * Not ported, and recorded here so it is not rediscovered as a surprise:
 * legacy's bulk create-by-upload (drop many files, get one record each) and
 * its per-tile bulk-select checkbox. `ViewProps` gives a view neither a create
 * affordance nor a selection API, and the record-colour border wants B15's
 * still-open `displc`.
 */

const PNG = Buffer.from(
  "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000155a30a2c0000000049454e44ae426082",
  "hex",
);

async function upload(api: APIRequestContext, workspaceId: string, name: string, mimeType: string) {
  const res = await api.post(`/api/workspaces/${workspaceId}/files`, {
    multipart: { file: { name, mimeType, buffer: PNG } },
  });
  expect(res.ok(), `upload failed: ${res.status()} ${await res.text()}`).toBeTruthy();
  return (await res.json()) as { url: string; name: string };
}

test("a folder is a wall of tiles, one per record, showing its file", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const doc = await createField(api, workspaceId, appId, tableId, "file", "Document");

  const picture = await upload(api, workspaceId, "photo.png", "image/png");
  const report = await upload(api, workspaceId, "report.pdf", "application/pdf");

  for (const [name, file] of [
    ["Holiday", picture],
    ["Q3 report", report],
    ["Nothing attached", null],
  ] as const) {
    const created = await api.post(entryPath(workspaceId, appId), {
      data: {
        typeId: tableId,
        data: { [title.id]: name, ...(file ? { [doc.id]: file } : {}) },
      },
    });
    expect(created.ok(), await created.text()).toBeTruthy();
  }

  const perspective = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives`,
    { data: { typeId: tableId, name: "Files", viewKind: "folder", config: {} } },
  );
  expect(perspective.ok(), await perspective.text()).toBeTruthy();
  const { id: perspectiveId } = (await perspective.json()) as { id: string };

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}?ppv=${perspectiveId}`);

  const wall = page.getByTestId("folder-wall");
  await expect(wall).toBeVisible();

  // Every record gets a tile, including the one with no file — a folder shows
  // what is in it, not only what happens to carry an attachment.
  await expect(wall.getByText("Holiday")).toBeVisible();
  await expect(wall.getByText("Q3 report")).toBeVisible();
  await expect(wall.getByText("Nothing attached")).toBeVisible();

  // The image renders as a picture; the PDF renders as an icon rather than a
  // broken <img> pointed at a PDF.
  await expect(wall.getByRole("img", { name: "photo.png" })).toBeVisible();
  await expect(wall.getByRole("img", { name: "report.pdf" })).toHaveCount(0);
  await expect(wall.getByText("report.pdf")).toBeVisible();

  // And it is emphatically not the tree it used to be: no expander controls.
  await expect(wall.getByText("▸")).toHaveCount(0);

  await context.close();
});

test("the folder view works before anybody configures it", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Name");
  const picture = await createField(api, workspaceId, appId, tableId, "image", "Picture");
  const file = await upload(api, workspaceId, "auto.png", "image/png");

  await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [title.id]: "Auto", [picture.id]: file } },
  });

  // Empty config on purpose: legacy used `type.auto.file` for this, and a
  // folder that shows nothing until it is configured is not a folder.
  const perspective = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives`,
    { data: { typeId: tableId, name: "Unconfigured", viewKind: "folder", config: {} } },
  );
  const { id: perspectiveId } = (await perspective.json()) as { id: string };

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}?ppv=${perspectiveId}`);

  await expect(
    page.getByTestId("folder-wall").getByRole("img", { name: "auto.png" }),
  ).toBeVisible();

  await context.close();
});

test("a table with no file field says so instead of rendering an empty wall", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Name");
  await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [title.id]: "No files here" } },
  });

  const perspective = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives`,
    { data: { typeId: tableId, name: "Fileless", viewKind: "folder", config: {} } },
  );
  const { id: perspectiveId } = (await perspective.json()) as { id: string };

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}?ppv=${perspectiveId}`);

  await expect(page.getByText(/Add a file, image, audio or video field/)).toBeVisible();

  await context.close();
});
