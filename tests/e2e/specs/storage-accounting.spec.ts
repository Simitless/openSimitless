import { type APIRequestContext, expect, request as pwRequest, test } from "@playwright/test";
import postgres from "postgres";
import { API_BASE_S3, createField, entryPath, freshApp, signInAsPlatformAdmin } from "./helpers";

/**
 * What is in the bucket, and who is paying for it.
 *
 * Three holes this closes, and all three were invisible rather than broken —
 * which is why they needed a test that looks at the store rather than at the
 * API:
 *
 *  1. `MAX_STORAGE_MB_PER_WORKSPACE` was enforced by walking the uploads
 *     directory, so it applied on local disk and nowhere else. The one
 *     deployment where storage is a bill — S3 — had no cap at all.
 *  2. A file attached to a form that is never saved is referenced by nothing
 *     and *marked* by nothing: no record was deleted, so the orphan sweep is
 *     never told it exists. It was stored, and paid for, forever.
 *  3. The parts of an incomplete multipart upload are billed and do not appear
 *     in a listing, so nothing could even see them.
 *
 * Everything here runs against :3002 and the in-memory S3 double, because
 * "against a bucket" is the case that was never covered.
 */

const S3_DOUBLE = "http://localhost:4569";
const MIB = 1024 * 1024;

const CONTROL_DB =
  process.env.CONTROL_DATABASE_URL ??
  "postgres://simitless:simitless@localhost:5433/simitless_control";

/** The storage keys marked for deletion in this workspace. */
async function markedKeys(workspaceId: string): Promise<string[]> {
  const sql = postgres(CONTROL_DB, { onnotice: () => {} });
  try {
    const rows = await sql<{ storage_key: string }[]>`
      SELECT storage_key FROM orphan_objects WHERE workspace_id = ${workspaceId}
    `;
    return rows.map((row) => row.storage_key).sort();
  } finally {
    await sql.end({ timeout: 5 });
  }
}

interface Usage {
  bytes: number;
  objects: number;
  measuredAt: string | null;
  quotaMb: number | null;
}

interface AuditResult {
  bytes: number;
  objects: number;
  marked: number;
  aborted: number;
  complete: boolean;
}

async function usageOf(api: APIRequestContext, workspaceId: string): Promise<Usage> {
  const response = await api.get(`/api/workspaces/${workspaceId}/storage`);
  expect(response.ok(), `usage read failed: ${response.status()}`).toBeTruthy();
  return (await response.json()) as Usage;
}

/**
 * Move every object and pending upload under a prefix back in time.
 *
 * The audit's rules are about age — an object older than the grace period, an
 * upload begun days ago — and the only alternatives are a test that waits a
 * week or a production knob that turns the grace period off. Backdating the
 * *store's* clock leaves the rule exactly as it ships.
 */
async function backdate(prefix: string, days = 30): Promise<void> {
  const control = await pwRequest.newContext({ baseURL: S3_DOUBLE });
  const response = await control.post(`/__test/backdate?prefix=${prefix}&days=${days}`);
  expect(response.ok(), "backdating the double failed").toBeTruthy();
  await control.dispose();
}

async function bucketState(prefix: string): Promise<{ objects: number; uploads: number }> {
  const control = await pwRequest.newContext({ baseURL: S3_DOUBLE });
  const response = await control.get(`/__test/state?prefix=${prefix}`);
  expect(response.ok()).toBeTruthy();
  const state = (await response.json()) as { objects: number; uploads: number };
  await control.dispose();
  return state;
}

/** Upload through the proxy route, at whichever depth `scope` asks for. */
async function upload(
  api: APIRequestContext,
  workspaceId: string,
  scope: { appId?: string; typeId?: string },
  name: string,
  size: number,
): Promise<string> {
  const path = scope.appId
    ? `/api/workspaces/${workspaceId}/applications/${scope.appId}/files${
        scope.typeId ? `?typeId=${scope.typeId}` : ""
      }`
    : `/api/workspaces/${workspaceId}/files`;
  const response = await api.post(path, {
    multipart: {
      file: { name, mimeType: "application/octet-stream", buffer: Buffer.alloc(size, 7) },
    },
  });
  expect(
    response.ok(),
    `upload failed: ${response.status()} ${await response.text()}`,
  ).toBeTruthy();
  return ((await response.json()) as { url: string }).url;
}

const keyOf = (url: string, workspaceId: string) =>
  `${workspaceId}/${url.replace(`/api/workspaces/${workspaceId}/files/`, "")}`;

test("an S3 workspace's usage is counted, and a member can read it", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp(API_BASE_S3);
  // Nothing uploaded, nothing measured — and those are two different facts.
  const before = await usageOf(api, workspaceId);
  expect(before).toMatchObject({ bytes: 0, objects: 0, measuredAt: null });

  await upload(api, workspaceId, { appId, typeId: tableId }, "one.bin", 4096);
  await upload(api, workspaceId, { appId, typeId: tableId }, "two.bin", 2048);

  const after = await usageOf(api, workspaceId);
  expect(after.bytes).toBe(4096 + 2048);
  expect(after.objects).toBe(2);
  // Still an accumulated figure rather than a checked one; only an audit
  // stamps this, and saying so is the point of the column.
  expect(after.measuredAt).toBeNull();
});

test("a workspace over its storage quota is refused, on S3 too", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp(API_BASE_S3);
  const admin = await signInAsPlatformAdmin(API_BASE_S3);
  const capped = await admin.patch(`/api/admin/workspaces/${workspaceId}/quota`, {
    data: { quotaEntries: null, quotaStorageMb: 1 },
  });
  expect(capped.ok(), `setting the cap failed: ${capped.status()}`).toBeTruthy();

  // Under the cap: allowed, and counted.
  await upload(api, workspaceId, { appId, typeId: tableId }, "small.bin", 512 * 1024);

  // Over it: refused. Before this the S3 driver had no cap to be over.
  const refused = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/files?typeId=${tableId}`,
    {
      multipart: {
        file: {
          name: "big.bin",
          mimeType: "application/octet-stream",
          buffer: Buffer.alloc(2 * MIB, 7),
        },
      },
    },
  );
  expect(refused.status()).toBe(403);
  expect(await refused.text()).toContain("storage quota reached");

  // And the direct-to-bucket path refuses at the ticket, before a single byte
  // is signed for — otherwise a 5 GB upload finds out at the end.
  const ticket = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/files/direct`,
    { data: { fileName: "big.mov", mime: "video/quicktime", size: 2 * MIB, typeId: tableId } },
  );
  expect(ticket.status()).toBe(403);

  await admin.dispose();
});

test("the audit measures the store, marks the abandoned upload, and spares the rest", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp(API_BASE_S3);
  const asset = await createField(api, workspaceId, appId, tableId, "file", "Asset");

  // Three objects, three different fates.
  const abandoned = await upload(api, workspaceId, { appId, typeId: tableId }, "ghost.bin", 1000);
  const kept = await upload(api, workspaceId, { appId, typeId: tableId }, "used.bin", 2000);
  const icon = await upload(api, workspaceId, { appId }, "logo.png", 3000);

  const created = await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: tableId,
      data: { [asset.id]: { url: kept, name: "used.bin", size: 2000, mime: "text/plain" } },
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();

  // Everything is minutes old, so a pass right now must find nothing: an
  // object written recently may be a direct upload whose form is still open.
  const admin = await signInAsPlatformAdmin(API_BASE_S3);
  const audit = async (): Promise<AuditResult> => {
    const response = await admin.post(`/api/admin/workspaces/${workspaceId}/storage/audit`);
    expect(
      response.ok(),
      `audit failed: ${response.status()} ${await response.text()}`,
    ).toBeTruthy();
    return (await response.json()) as AuditResult;
  };
  expect((await audit()).marked).toBe(0);

  await backdate(`${workspaceId}/`);
  const result = await audit();

  // The measurement is of the store, not of our own arithmetic.
  expect(result.objects).toBe(3);
  expect(result.bytes).toBe(1000 + 2000 + 3000);
  expect(result.marked).toBe(1);

  // Only the abandoned one. The referenced file is referenced; the app icon is
  // not a record's file at all, and `liveFileKeys` has nothing to say about it
  // — which is exactly why the audit refuses to judge it.
  expect(await markedKeys(workspaceId)).toEqual([keyOf(abandoned, workspaceId)]);
  expect(await markedKeys(workspaceId)).not.toContain(keyOf(icon, workspaceId));

  // And the figure is now one that was checked against the bucket.
  const usage = await usageOf(api, workspaceId);
  expect(usage.bytes).toBe(6000);
  expect(usage.objects).toBe(3);
  expect(usage.measuredAt).not.toBeNull();

  await admin.dispose();
});

test("an incomplete multipart upload nobody finished is aborted", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp(API_BASE_S3);
  const ticket = await api.post(
    `/api/workspaces/${workspaceId}/applications/${appId}/files/direct`,
    {
      data: {
        fileName: "never-finished.mov",
        mime: "video/quicktime",
        size: 20 * MIB,
        typeId: tableId,
      },
    },
  );
  expect(ticket.ok(), await ticket.text()).toBeTruthy();
  expect(((await ticket.json()) as { mode: string }).mode).toBe("multipart");
  expect((await bucketState(`${workspaceId}/`)).uploads).toBe(1);

  const admin = await signInAsPlatformAdmin(API_BASE_S3);
  const audit = async (): Promise<AuditResult> => {
    const response = await admin.post(`/api/admin/workspaces/${workspaceId}/storage/audit`);
    expect(response.ok(), `audit failed: ${response.status()}`).toBeTruthy();
    return (await response.json()) as AuditResult;
  };

  // A young upload is left alone: somebody may still be sending a 40 GB asset
  // over a poor connection, and cancelling that because a cron job ran throws
  // away hours of their transfer.
  expect((await audit()).aborted).toBe(0);
  expect((await bucketState(`${workspaceId}/`)).uploads).toBe(1);

  await backdate(`${workspaceId}/`);
  expect((await audit()).aborted).toBe(1);
  expect((await bucketState(`${workspaceId}/`)).uploads).toBe(0);

  await admin.dispose();
});
