import { type APIRequestContext, expect, test } from "@playwright/test";
import { API_BASE, API_BASE_S3, freshApp } from "./helpers";

/**
 * Bytes leaving the platform, attributed to the workspace they left for.
 *
 * The gap this closes: `workspace_storage` counts what a workspace *keeps*,
 * and on an object store that is usually the smaller half of the bill. Egress
 * is billed per gigabyte served, and a workspace collaborating on video — the
 * case direct upload exists for — is cheap to store and expensive to serve.
 * Nothing counted a byte of it.
 *
 * Both drivers are exercised because they are measured in genuinely different
 * ways, and only one of them is a measurement:
 *
 *  - **local (:3001)** — the bytes leave through this process, so the
 *    response's own `Content-Length` is the truth;
 *  - **S3 (:3002)** — the read is a 302 to the bucket and the bytes never
 *    touch us, so what is counted is the size of the object whose download we
 *    authorised.
 *
 * Every assertion is on a *delta* around one download rather than on a total.
 * A workspace's figure includes every API response it has ever been served,
 * which is real bandwidth and correctly counted — but it makes any absolute
 * expectation a hostage to how many requests the fixture happened to make.
 */

const FILE_BYTES = 64 * 1024;

interface Bandwidth {
  month: { bytes: number; responses: number; unmeasured: number; from: string; to: string };
  days: { day: string; bytes: number; responses: number; unmeasured: number }[];
}

async function bandwidthOf(api: APIRequestContext, workspaceId: string): Promise<Bandwidth> {
  const response = await api.get(`/api/workspaces/${workspaceId}/bandwidth`);
  expect(response.ok(), `bandwidth read failed: ${response.status()}`).toBeTruthy();
  return (await response.json()) as Bandwidth;
}

async function upload(
  api: APIRequestContext,
  workspaceId: string,
  appId: string,
  typeId: string,
): Promise<string> {
  const response = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/files?typeId=${typeId}`,
    {
      multipart: {
        file: {
          name: "clip.bin",
          mimeType: "application/octet-stream",
          buffer: Buffer.alloc(FILE_BYTES, 3),
        },
      },
    },
  );
  expect(
    response.ok(),
    `upload failed: ${response.status()} ${await response.text()}`,
  ).toBeTruthy();
  return ((await response.json()) as { url: string }).url;
}

test("a download off local disk is counted, measured, against its workspace", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp();
  const url = await upload(api, workspaceId, appId, tableId);

  const before = await bandwidthOf(api, workspaceId);
  const fetched = await api.get(url);
  expect(fetched.status()).toBe(200);
  expect((await fetched.body()).byteLength).toBe(FILE_BYTES);
  const after = await bandwidthOf(api, workspaceId);

  // The file's own bytes are in there. Greater-than-or-equal because the
  // `before` read is itself a response this workspace was served, and counting
  // that is correct rather than noise.
  expect(after.month.bytes - before.month.bytes).toBeGreaterThanOrEqual(FILE_BYTES);
  expect(after.month.responses).toBeGreaterThan(before.month.responses);

  // And it is a *measured* figure: on local disk the bytes pass through this
  // process, so nothing about this download should land in `unmeasured`.
  expect(after.month.unmeasured).toBe(before.month.unmeasured);

  // Today's row exists and is inside the month window the response reports.
  const today = after.days.at(0);
  expect(today?.day).toBe(after.month.to);
  expect(after.month.from.endsWith("-01")).toBe(true);
});

test("an S3 download is counted from the object we authorised", async () => {
  // The bytes never pass through this server — that is the whole point of the
  // presign redirect — so this is the case that had no measurement at all and
  // the one an S3 bill is actually made of.
  const { api, workspaceId, appId, tableId } = await freshApp(API_BASE_S3);
  const url = await upload(api, workspaceId, appId, tableId);
  expect(url.startsWith(`/api/workspaces/${workspaceId}/files/`)).toBe(true);

  const before = await bandwidthOf(api, workspaceId);
  const fetched = await api.get(url); // 302 → the double, followed automatically
  expect(fetched.status()).toBe(200);
  const after = await bandwidthOf(api, workspaceId);

  expect(after.month.bytes - before.month.bytes).toBeGreaterThanOrEqual(FILE_BYTES);

  // Measured rather than merely counted: the upload taught the size cache on
  // the way past, so the first read of this object already knows how big it
  // is. Without that, every first read would be an unmeasured one.
  expect(after.month.unmeasured).toBe(before.month.unmeasured);
});

test("bytes are billed to the workspace they were served for, and no other", async () => {
  // The rule that matters commercially: an attribution that can be wrong is
  // worse than one that is absent, because on a hosted deployment being wrong
  // means it landed on somebody else's invoice.
  const mine = await freshApp();
  const theirs = await freshApp();
  const url = await upload(mine.api, mine.workspaceId, mine.appId, mine.tableId);

  const before = await bandwidthOf(theirs.api, theirs.workspaceId);
  await mine.api.get(url);
  const after = await bandwidthOf(theirs.api, theirs.workspaceId);

  // The neighbour's figure moved only by its own two bandwidth reads, which
  // are far smaller than the file.
  expect(after.month.bytes - before.month.bytes).toBeLessThan(FILE_BYTES);
});

test("a refused read is not billed to the workspace that refused it", async () => {
  // A 403 is a few bytes of JSON, and those bytes are real — but the file's
  // are not sent, so they must not be counted. Getting this wrong would let
  // anybody run up a stranger's bandwidth line by requesting their files.
  const owner = await freshApp();
  const stranger = await freshApp();
  const url = await upload(owner.api, owner.workspaceId, owner.appId, owner.tableId);

  const before = await bandwidthOf(owner.api, owner.workspaceId);
  const refused = await stranger.api.get(`${API_BASE}${url}`);
  expect(refused.status()).toBe(403);
  const after = await bandwidthOf(owner.api, owner.workspaceId);

  expect(after.month.bytes - before.month.bytes).toBeLessThan(FILE_BYTES);
});
