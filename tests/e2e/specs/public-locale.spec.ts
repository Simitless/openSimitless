import { expect, test } from "@playwright/test";
import { createField, entryPath, freshApp } from "./helpers";

/**
 * B52 — the visitor surfaces, in the visitor's language.
 *
 * B48 took the maker's screens through the twelve dictionaries and left the
 * pages a *stranger* sees in English: the portal, the share reader, the public
 * create form, an open app. Those are the pages least likely to share the
 * maker's language — an app's customers are whoever the app is for.
 *
 * The language comes from the browser (`navigator.languages`, with an explicit
 * choice in `localStorage` winning), so this drives it the way a real visitor
 * would: a context with a French locale, and no session anywhere.
 */

test("a French-speaking stranger reads the public form and the dead-link notice in French", async ({
  browser,
}) => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  await createField(api, workspaceId, appId, tableId, "text", "Customer");
  const link = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}/create-link`,
  );
  expect(link.ok(), await link.text()).toBeTruthy();
  const { secret } = (await link.json()) as { secret: string };

  const stranger = await browser.newContext({ locale: "fr-FR" });
  const visitor = await stranger.newPage();
  await visitor.goto(`/create/${workspaceId}/${secret}`);
  await expect(
    visitor.getByText("Remplissez le formulaire ci-dessous", { exact: false }),
  ).toBeVisible();

  // And the refusal too — an error page in the wrong language is the one a
  // reader most needs to understand.
  const revoked = await api.delete(
    `/api/workspaces/${workspaceId}/applications/${appId}/types/${tableId}/create-link`,
  );
  expect(revoked.status()).toBe(204);
  await visitor.reload();
  await expect(visitor.getByTestId("public-notice")).toContainText("n'est pas disponible");

  await stranger.close();
});

test("a Welsh-speaking stranger reads a shared view in Welsh", async ({ browser }) => {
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
  const perspectiveId = ((await perspective.json()) as { id: string }).id;
  const shared = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/perspectives/${perspectiveId}/share`,
  );
  const { token } = (await shared.json()) as { token: string };

  // Welsh, Gaelic and Scots are not decoration here — they are part of what
  // the platform is for, so one of them is what this asserts on.
  const stranger = await browser.newContext({ locale: "cy" });
  const visitor = await stranger.newPage();
  await visitor.goto(`/p/${token}`);
  // The maker's own words stay the maker's: the table name and the records
  // are data, and only the chrome around them is translated.
  await expect(visitor.getByText("Acme Ltd")).toBeVisible();
  await expect(visitor.getByText("darllen yn unig", { exact: false })).toBeVisible();
  await expect(visitor.getByText("Wedi'i bweru gan Simitless")).toBeVisible();

  await stranger.close();
});
