import { type APIRequestContext, expect, test } from "@playwright/test";
import { entryPath, freshApp } from "./helpers";

/**
 * B27 — the half of page publishing that was never reachable.
 *
 * M60 P2 shipped the share token, the public route and the rule that an embed
 * only draws from something published in its own right — and no UI. There was
 * no way to mint a share and nothing to open one with, so the capability, the
 * routes and their tests all described a feature nobody could use. These tests
 * go through the browser precisely because that was the missing part: the
 * server side is covered by `page-publishing.spec.ts` already.
 */

/** Create a page the way the notebook tree does, and return its id. */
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
    data: {
      typeId: pageType?.id,
      data: { [titleField!.id]: title, [bodyField!.id]: body },
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  return ((await created.json()) as { id: string }).id;
}

test("a maker publishes a page, a stranger reads it, and unpublishing takes it back", async ({
  browser,
}) => {
  const { api, workspaceId, appId } = await freshApp();
  const pageId = await makePage(api, workspaceId, appId, "Runbook", "<p>Turn it off and on</p>");

  const authored = await browser.newContext({ storageState: await api.storageState() });
  const editor = await authored.newPage();
  await editor.goto(`/w/${workspaceId}/a/${appId}/pages/${pageId}`);

  const publishPanel = editor.getByTestId("page-publish");
  await expect(publishPanel).toBeVisible();
  await publishPanel.getByRole("button", { name: "Publish to a public link" }).click();

  // The link is the whole grant, so it has to be readable off the screen —
  // there is no other way for the maker to get at it.
  const link = publishPanel.getByRole("link");
  await expect(link).toBeVisible();
  const url = await link.getAttribute("href");
  expect(url, "the publish panel should show the public URL").toBeTruthy();

  // A stranger: a context with no storage state at all, not merely a
  // different user. This is the audience a public link really has.
  const stranger = await browser.newContext();
  const visitor = await stranger.newPage();
  await visitor.goto(url as string);
  await expect(visitor.getByTestId("public-page")).toBeVisible();
  await expect(visitor.getByRole("heading", { name: "Runbook" })).toBeVisible();
  await expect(visitor.getByText("Turn it off and on")).toBeVisible();

  // Unpublish, and the same URL stops working — for the same stranger, in the
  // same browser, with the page already loaded once.
  await publishPanel.getByRole("button", { name: "Unpublish" }).click();
  await expect(
    publishPanel.getByRole("button", { name: "Publish to a public link" }),
  ).toBeVisible();

  await visitor.reload();
  await expect(visitor.getByTestId("public-page")).toHaveCount(0);
  // A written notice, not the server's own error string: the 2026-08-14
  // visitor sweep found this printing "share not found" in red in the corner.
  await expect(visitor.getByTestId("public-notice")).toBeVisible();
  await expect(visitor.getByTestId("public-notice")).toContainText("not available");

  await stranger.close();
  await authored.close();
});

test("an embed of something unpublished draws nothing, not an error", async ({ browser }) => {
  // The composition rule, seen from the reader's side: the prose around an
  // unpublished embed must still read. Telling a visitor that something they
  // cannot see exists is worse than showing them the page without it.
  const { api, workspaceId, appId } = await freshApp();
  const body =
    '<p>Before</p><div data-embed="perspective" data-embed-id="psp_never_published"></div><p>After</p>';
  const pageId = await makePage(api, workspaceId, appId, "Guide", body);

  const published = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/pages/${pageId}/share`,
  );
  expect(published.ok(), await published.text()).toBeTruthy();
  const { token } = (await published.json()) as { token: string };

  const stranger = await browser.newContext();
  const visitor = await stranger.newPage();
  await visitor.goto(`/p/page/${token}`);

  await expect(visitor.getByText("Before")).toBeVisible();
  await expect(visitor.getByText("After")).toBeVisible();
  await expect(visitor.getByTestId("page-embed")).toHaveCount(0);

  await stranger.close();
});
