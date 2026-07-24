import { type APIRequestContext, expect, request as pwRequest, test } from "@playwright/test";
import { API_BASE, freshApp } from "./helpers";

/**
 * H10 — uploaded files must not be world-readable. `/files/*` is authorised by
 * EITHER a signed, expiring URL OR a member session; anything else is 403.
 */

async function uploadImage(
  api: APIRequestContext,
  workspaceId: string,
): Promise<string> {
  // A tiny valid PNG (1×1). Content doesn't matter for the access checks.
  const png = Buffer.from(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000155a30a2c0000000049454e44ae426082",
    "hex",
  );
  const res = await api.post(`/api/workspaces/${workspaceId}/files`, {
    multipart: {
      file: { name: "pic.png", mimeType: "image/png", buffer: png },
    },
  });
  expect(res.ok(), `upload failed: ${res.status()} ${await res.text()}`).toBeTruthy();
  const { url } = (await res.json()) as { url: string };
  expect(url.startsWith("/files/")).toBeTruthy();
  return url;
}

test("a member with a session can fetch their workspace's file", async () => {
  const { api, workspaceId } = await freshApp();
  const url = await uploadImage(api, workspaceId);
  // Same context = same session cookie → allowed.
  const res = await api.get(url);
  expect(res.status()).toBe(200);
  // Hardened headers so an SVG/HTML upload can't execute in our origin.
  expect(res.headers()["content-disposition"]).toContain("attachment");
  expect(res.headers()["x-content-type-options"]).toBe("nosniff");
});

test("an unauthenticated request with no signature is refused (403)", async () => {
  const { api, workspaceId } = await freshApp();
  const url = await uploadImage(api, workspaceId);

  // A brand-new context has no session cookie and no signature.
  const anon = await pwRequest.newContext({ baseURL: API_BASE });
  const res = await anon.get(url);
  expect(res.status()).toBe(403);
  await anon.dispose();
});

test("a non-member with a session cannot fetch another workspace's file", async () => {
  const owner = await freshApp();
  const url = await uploadImage(owner.api, owner.workspaceId);

  // A different signed-in user who is not a member of the owner's workspace.
  const stranger = await freshApp();
  const res = await stranger.api.get(url);
  expect(res.status()).toBe(403);
});
