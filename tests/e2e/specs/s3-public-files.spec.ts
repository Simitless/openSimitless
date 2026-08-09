import { type APIRequestContext, expect, request as pwRequest, test } from "@playwright/test";
import { API_BASE_S3, freshApp } from "./helpers";

/**
 * A guest can see the pictures, on an S3 deployment.
 *
 * They could not. `signFileUrlsInRows` / `signConfigFileUrls` only ever signed
 * the local driver's `/files/…` shape, and the S3 route that serves everything
 * else sat behind plain workspace membership — so a guest on a public app, a
 * portal end-user, or anyone opening a share link received the config and the
 * rows perfectly and then got a 401 for every image in them.
 *
 * It went unnoticed because the S3 driver had no test coverage: every other
 * file spec runs on local disk, where `/files/*` has always accepted a signed
 * token. `files-access.spec.ts` is the local-disk half of this; the two are
 * deliberately the same assertions against the two drivers.
 *
 * Runs against the :3002 instance, which is configured for S3 (see
 * `playwright.config.ts` and `s3-double.mjs`).
 */

const PNG = Buffer.from(
  "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000155a30a2c0000000049454e44ae426082",
  "hex",
);

/** Upload through the proxy route — small file, and the path is not the point. */
async function upload(api: APIRequestContext, workspaceId: string, appId: string): Promise<string> {
  const response = await api.post(`/api/workspaces/${workspaceId}/applications/${appId}/files`, {
    multipart: { file: { name: "logo.png", mimeType: "image/png", buffer: PNG } },
  });
  expect(
    response.ok(),
    `upload failed: ${response.status()} ${await response.text()}`,
  ).toBeTruthy();
  const { url } = (await response.json()) as { url: string };
  // The S3 driver's shape, which is what makes this spec about the right thing.
  expect(url.startsWith(`/api/workspaces/${workspaceId}/files/`)).toBe(true);
  return url;
}

test("a guest on a public app can load an S3-stored branding image", async () => {
  const { api, workspaceId, appId } = await freshApp(API_BASE_S3);
  const url = await upload(api, workspaceId, appId);

  const branded = await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { open: true, config: { iconUrl: url } },
  });
  expect(branded.ok(), await branded.text()).toBeTruthy();

  const anon = await pwRequest.newContext({ baseURL: API_BASE_S3 });
  const page = await anon.get(`/api/open/${workspaceId}/${appId}`);
  expect(page.ok(), `open app fetch failed: ${page.status()}`).toBeTruthy();
  const iconUrl = ((await page.json()) as { config?: { iconUrl?: string } }).config?.iconUrl ?? "";

  expect(iconUrl, "the icon url must be signed for guests").toContain("sig=");
  // Still the S3 route: signing must not move a url onto the other driver's.
  expect(iconUrl.startsWith(`/api/workspaces/${workspaceId}/files/`)).toBe(true);

  // And the signature works — the whole point, and what used to 401.
  const image = await anon.get(iconUrl, { maxRedirects: 5 });
  expect(image.status(), "a guest must be able to load the branding image").toBe(200);
  expect(Buffer.from(await image.body()).equals(PNG)).toBe(true);

  // The unsigned form of the same file stays refused.
  const unsigned = await anon.get(iconUrl.split("?")[0] ?? "");
  expect(unsigned.status()).toBe(403);
  await anon.dispose();
});

test("a member still reads it with nothing but their session", async () => {
  // The signature is an addition, not a replacement: a logged-in member never
  // has a signed url to hand, and their session has to keep working.
  const { api, workspaceId, appId } = await freshApp(API_BASE_S3);
  const url = await upload(api, workspaceId, appId);
  const response = await api.get(url, { maxRedirects: 5 });
  expect(response.status()).toBe(200);
  expect(Buffer.from(await response.body()).equals(PNG)).toBe(true);
});

test("a signed-in stranger cannot read another workspace's file", async () => {
  const owner = await freshApp(API_BASE_S3);
  const url = await upload(owner.api, owner.workspaceId, owner.appId);
  const stranger = await freshApp(API_BASE_S3);
  expect((await stranger.api.get(url)).status()).toBe(403);
});

test("a signature for one file does not open another", async () => {
  // The token covers the object, not the workspace: lifting the query string
  // off a url you were legitimately given must not read the file next to it.
  const { api, workspaceId, appId } = await freshApp(API_BASE_S3);
  const first = await upload(api, workspaceId, appId);
  const second = await upload(api, workspaceId, appId);
  expect(first).not.toBe(second);

  const branded = await api.patch(`/api/workspaces/${workspaceId}/applications/${appId}`, {
    data: { open: true, config: { iconUrl: first } },
  });
  expect(branded.ok()).toBeTruthy();

  const anon = await pwRequest.newContext({ baseURL: API_BASE_S3 });
  const page = await anon.get(`/api/open/${workspaceId}/${appId}`);
  const signed = ((await page.json()) as { config?: { iconUrl?: string } }).config?.iconUrl ?? "";
  const query = signed.slice(signed.indexOf("?"));

  expect((await anon.get(`${second}${query}`)).status()).toBe(403);
  await anon.dispose();
});
