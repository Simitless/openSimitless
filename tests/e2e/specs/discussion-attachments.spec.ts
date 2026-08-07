import { type APIRequestContext, expect, test } from "@playwright/test";
import { createField, entryPath, freshApp } from "./helpers";

/**
 * B32 — a file attached to a message shows up **in** the thread.
 *
 * Legacy rendered a message's file inline (`filePreview inline=true`). Until
 * now the discussion view drew only the body, so a photo attached to a message
 * was invisible unless you opened the record — the data was there and the view
 * simply did not say so.
 *
 * The composer's upload zone is deliberately not ported: `ViewProps` gives a
 * view no create affordance to hang one on, so messages are still written
 * through the ordinary record form. Said here so the gap is recorded rather
 * than discovered.
 */

/** A 1×1 PNG — the bytes do not matter, only that a real file exists. */
const PNG = Buffer.from(
  "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000155a30a2c0000000049454e44ae426082",
  "hex",
);

async function upload(api: APIRequestContext, workspaceId: string, name: string) {
  const res = await api.post(`/api/workspaces/${workspaceId}/files`, {
    multipart: { file: { name, mimeType: "image/png", buffer: PNG } },
  });
  expect(res.ok(), `upload failed: ${res.status()} ${await res.text()}`).toBeTruthy();
  return (await res.json()) as { url: string; name: string; size: number; mime?: string };
}

/** A discussion table with a body field, a photo field and one message. */
async function discussionFixture() {
  const app = await freshApp();
  const { api, workspaceId, appId, tableId } = app;
  const body = await createField(api, workspaceId, appId, tableId, "textblock", "Message");
  const photo = await createField(api, workspaceId, appId, tableId, "image", "Photo");

  const perspective = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives`,
    {
      data: {
        typeId: tableId,
        name: "Thread",
        viewKind: "discussion",
        config: { bodyFieldId: body.id },
      },
    },
  );
  expect(perspective.ok(), await perspective.text()).toBeTruthy();
  const { id: perspectiveId } = (await perspective.json()) as { id: string };

  return { ...app, body, photo, perspectiveId };
}

test("a message's attachment renders inside the message", async ({ browser }) => {
  const { api, workspaceId, appId, tableId, body, photo, perspectiveId } =
    await discussionFixture();
  const file = await upload(api, workspaceId, "holiday.png");

  const withFile = await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: tableId,
      data: { [body.id]: "look at this", [photo.id]: file },
    },
  });
  expect(withFile.ok(), await withFile.text()).toBeTruthy();
  // A second message with no attachment: the absence has to be visible too, or
  // the assertion below could pass because every message grew an empty box.
  const withoutFile = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [body.id]: "just talking" } },
  });
  expect(withoutFile.ok(), await withoutFile.text()).toBeTruthy();

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}?ppv=${perspectiveId}`);

  await expect(page.getByText("look at this")).toBeVisible();
  await expect(page.getByText("just talking")).toBeVisible();

  // Exactly one message carries an attachment block.
  const blocks = page.getByTestId("message-attachments");
  await expect(blocks).toHaveCount(1);
  await expect(blocks.getByRole("img")).toBeVisible();

  await context.close();
});

test("unticking the field leaves it out of the thread", async ({ browser }) => {
  const { api, workspaceId, appId, tableId, body, photo, perspectiveId } =
    await discussionFixture();
  const file = await upload(api, workspaceId, "hidden.png");
  await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [body.id]: "with a file", [photo.id]: file } },
  });

  // An explicit empty list is not the same as an absent one: absent means
  // "show every file field", which is what makes an attachment visible without
  // anybody configuring the view first.
  const updated = await api.patch(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives/${perspectiveId}`,
    { data: { config: { bodyFieldId: body.id, attachmentFieldIds: [] } } },
  );
  expect(updated.ok(), await updated.text()).toBeTruthy();

  const context = await browser.newContext({ storageState: await api.storageState() });
  const page = await context.newPage();
  await page.goto(`/w/${workspaceId}/a/${appId}?ppv=${perspectiveId}`);

  await expect(page.getByText("with a file")).toBeVisible();
  await expect(page.getByTestId("message-attachments")).toHaveCount(0);

  await context.close();
});
