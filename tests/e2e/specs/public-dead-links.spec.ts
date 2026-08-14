import { expect, test } from "@playwright/test";
import { createField, entryPath, freshApp } from "./helpers";

/**
 * The 2026-08-14 visitor sweep: what a stranger meets when a public link has
 * stopped working.
 *
 * Every one of these is an ordinary event — a maker unpublishes a view, a
 * create link is rotated, an address is copied out of an email one character
 * short. Three of the four readers used to answer with the server's own error
 * string ("share not found") in red in the top-left corner of a blank page,
 * which reads as a broken product rather than as a link that was taken down.
 * `PublicNotice` is the one voice they now share; these are the assertions
 * that keep them there.
 */

test("a revoked share link answers with a notice, not the server's error string", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const title = await createField(api, workspaceId, appId, tableId, "text", "Customer");
  const created = await api.post(entryPath(workspaceId, appId), {
    data: { typeId: tableId, data: { [title.id]: "Acme Ltd" } },
  });
  expect(created.ok(), await created.text()).toBeTruthy();

  const perspective = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives`,
    { data: { name: "Customers", typeId: tableId, viewKind: "table", config: {} } },
  );
  expect(perspective.ok(), await perspective.text()).toBeTruthy();
  const perspectiveId = ((await perspective.json()) as { id: string }).id;
  const shared = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives/${perspectiveId}/share`,
  );
  expect(shared.ok(), await shared.text()).toBeTruthy();
  const { token } = (await shared.json()) as { token: string };

  // A stranger — no session at all, which is the audience a share link has.
  const stranger = await browser.newContext();
  const visitor = await stranger.newPage();
  await visitor.goto(`/p/${token}`);
  await expect(visitor.getByText("Acme Ltd")).toBeVisible();

  const revoked = await api.delete(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives/${perspectiveId}/share`,
  );
  expect(revoked.ok(), await revoked.text()).toBeTruthy();

  await visitor.reload();
  await expect(visitor.getByTestId("public-notice")).toBeVisible();
  await expect(visitor.getByTestId("public-notice")).toContainText("not available");
  // The record is gone with the share, and so is the server's own wording.
  await expect(visitor.getByText("Acme Ltd")).toHaveCount(0);
  await expect(visitor.getByText("share not found")).toHaveCount(0);

  await stranger.close();
});

test("a revoked create link answers in the same voice", async ({ browser }) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  await createField(api, workspaceId, appId, tableId, "text", "Customer");
  const link = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}/create-link`,
  );
  expect(link.ok(), await link.text()).toBeTruthy();
  const { secret } = (await link.json()) as { secret: string };

  const stranger = await browser.newContext();
  const visitor = await stranger.newPage();
  await visitor.goto(`/create/${workspaceId}/${secret}`);
  await expect(visitor.getByRole("button", { name: "Save" })).toBeVisible();

  const revoked = await api.delete(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}/create-link`,
  );
  expect(revoked.status()).toBe(204);

  await visitor.reload();
  await expect(visitor.getByTestId("public-notice")).toBeVisible();
  await expect(visitor.getByRole("button", { name: "Save" })).toHaveCount(0);

  await stranger.close();
});
