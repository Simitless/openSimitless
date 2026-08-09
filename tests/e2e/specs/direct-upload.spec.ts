import { type APIRequestContext, expect, test } from "@playwright/test";
import { API_BASE_S3, createField, entryPath, freshApp } from "./helpers";

/**
 * Uploading straight to the bucket, which is how a multi-gigabyte asset gets
 * anywhere near this platform without going through the server's memory.
 *
 * Run against the second server instance on :3002, configured for S3 against
 * the in-memory double (see `s3-double.mjs`, and note what it does not prove:
 * it checks that a request *looks* presigned, not that real S3 would accept
 * the signature).
 *
 * The file below is deliberately over the 16 MiB multipart threshold, so this
 * exercises the real production constants — splitting into 8 MiB parts,
 * uploading them, and reassembling — rather than a shrunken test-only plan
 * that would leave the actual arithmetic unrun.
 */

interface PutTicket {
  mode: "put";
  key: string;
  url: string;
  uploadUrl: string;
  headers: Record<string, string>;
}
interface MultipartTicket {
  mode: "multipart";
  key: string;
  url: string;
  uploadId: string;
  partSize: number;
  partCount: number;
}

const MIB = 1024 * 1024;

/** Bytes that differ per position, so a mis-ordered reassembly cannot pass. */
function pattern(size: number): Buffer {
  const buffer = Buffer.alloc(size);
  for (let index = 0; index < size; index++) buffer[index] = (index * 31 + (index >> 16)) & 0xff;
  return buffer;
}

const direct = (workspaceId: string, appId: string) =>
  `/api/workspaces/${workspaceId}/applications/${appId}/files/direct`;

/** Drive the whole client-side dance, as `apps/web/src/upload.ts` does. */
async function uploadDirect(
  api: APIRequestContext,
  workspaceId: string,
  appId: string,
  typeId: string,
  name: string,
  bytes: Buffer,
): Promise<{ url: string; size: number; mime: string; key: string; partCount: number }> {
  const base = direct(workspaceId, appId);
  const ticketResponse = await api.post(base, {
    data: { fileName: name, mime: "application/octet-stream", size: bytes.byteLength, typeId },
  });
  expect(ticketResponse.ok(), await ticketResponse.text()).toBeTruthy();
  const ticket = (await ticketResponse.json()) as PutTicket | MultipartTicket;

  if (ticket.mode === "put") {
    const put = await api.fetch(ticket.uploadUrl, {
      method: "PUT",
      headers: ticket.headers,
      data: bytes,
    });
    expect(put.ok(), `PUT failed: ${put.status()}`).toBeTruthy();
    const done = await api.post(`${base}/complete`, { data: { key: ticket.key, name } });
    expect(done.ok(), await done.text()).toBeTruthy();
    return { ...((await done.json()) as never), key: ticket.key, partCount: 1 };
  }

  // Parts are sent out of order on purpose: they upload in parallel in the
  // browser and arrive however they arrive. The object must still assemble
  // correctly, which is a property of the completion document's ordering.
  const numbers = Array.from({ length: ticket.partCount }, (_, index) => index + 1).reverse();
  const parts: { partNumber: number; etag: string }[] = [];
  for (const partNumber of numbers) {
    const signed = await api.post(`${base}/part`, {
      data: { key: ticket.key, uploadId: ticket.uploadId, partNumber },
    });
    expect(signed.ok(), await signed.text()).toBeTruthy();
    const { url } = (await signed.json()) as { url: string };
    const start = (partNumber - 1) * ticket.partSize;
    const slice = bytes.subarray(start, Math.min(start + ticket.partSize, bytes.byteLength));
    const sent = await api.fetch(url, { method: "PUT", data: slice });
    expect(sent.ok(), `part ${partNumber} failed: ${sent.status()}`).toBeTruthy();
    const etag = sent.headers().etag;
    expect(etag, "the store must return an ETag per part").toBeTruthy();
    parts.push({ partNumber, etag: etag as string });
  }

  const done = await api.post(`${base}/complete`, {
    data: { key: ticket.key, uploadId: ticket.uploadId, parts, name },
  });
  expect(done.ok(), await done.text()).toBeTruthy();
  return { ...((await done.json()) as never), key: ticket.key, partCount: ticket.partCount };
}

test("a large file uploads in parts, straight to the bucket, and comes back whole", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp(API_BASE_S3);
  const bytes = pattern(20 * MIB);

  const stored = await uploadDirect(api, workspaceId, appId, tableId, "Grande Séquence.mov", bytes);

  // Over the 16 MiB threshold, so it was genuinely cut up: 20 MiB in 8 MiB
  // parts is three. A test that quietly took the single-PUT path would prove
  // nothing about the code this exists for.
  expect(stored.partCount).toBe(3);

  // The key is foldered and the name standardised, exactly as the proxy path
  // produces — one shape however the bytes arrived.
  expect(stored.key).toMatch(
    new RegExp(`^${workspaceId}/${appId}/${tableId}/grande-sequence-[0-9a-f]{8}\\.mov$`),
  );

  // The size comes from the store, not from what the client claimed.
  expect(stored.size).toBe(bytes.byteLength);

  // And the object is byte-for-byte what went up — the assertion that catches
  // a mis-ordered reassembly, which no status code reports.
  const fetched = await api.get(stored.url);
  expect(fetched.ok(), `fetching back failed: ${fetched.status()}`).toBeTruthy();
  expect(Buffer.from(await fetched.body()).equals(bytes)).toBe(true);
});

test("a small file takes the single-PUT path", async () => {
  const { api, workspaceId, appId, tableId } = await freshApp(API_BASE_S3);
  const bytes = pattern(64 * 1024);
  const stored = await uploadDirect(api, workspaceId, appId, tableId, "small.bin", bytes);
  expect(stored.partCount).toBe(1);
  expect(stored.size).toBe(bytes.byteLength);
  const fetched = await api.get(stored.url);
  expect(Buffer.from(await fetched.body()).equals(bytes)).toBe(true);
});

test("an uploaded file works as a record's value", async () => {
  // The end of the story: the URL the ticket produced is one the rest of the
  // platform already understands, so nothing downstream has to learn that a
  // file arrived by a different road.
  const { api, workspaceId, appId, tableId } = await freshApp(API_BASE_S3);
  const asset = await createField(api, workspaceId, appId, tableId, "file", "Asset");
  const bytes = pattern(1024);
  const stored = await uploadDirect(api, workspaceId, appId, tableId, "clip.bin", bytes);

  const created = await api.post(entryPath(workspaceId, appId), {
    data: {
      typeId: tableId,
      data: {
        [asset.id]: {
          url: stored.url,
          name: "clip.bin",
          size: stored.size,
          mime: stored.mime,
        },
      },
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  expect(JSON.stringify(await created.json())).toContain(stored.url);
});

test("the server mints the key; a client cannot upload into another workspace", async () => {
  // The whole security property of presigning. If a caller could name the key,
  // a presigned URL would be a write to anywhere in the bucket.
  const victim = await freshApp(API_BASE_S3);
  const attacker = await freshApp(API_BASE_S3);
  const base = direct(attacker.workspaceId, attacker.appId);

  const ticket = await attacker.api.post(base, {
    data: { fileName: "mine.bin", mime: "application/octet-stream", size: 10 },
  });
  expect(ticket.ok()).toBeTruthy();
  const { key } = (await ticket.json()) as PutTicket;
  // The key it got is under the attacker's own workspace, not one they chose.
  expect(key.startsWith(`${attacker.workspaceId}/`)).toBe(true);

  // And a follow-up call naming somebody else's key is refused rather than
  // signed — the key travels through the client, so it is request data again
  // by the time it comes back.
  const forged = await attacker.api.post(`${base}/complete`, {
    data: { key: `${victim.workspaceId}/app/type/evil.bin`, name: "evil.bin" },
  });
  expect(forged.status()).toBe(403);

  const forgedPart = await attacker.api.post(`${base}/part`, {
    data: { key: `${victim.workspaceId}/app/type/evil.bin`, uploadId: "u1", partNumber: 1 },
  });
  expect(forgedPart.status()).toBe(403);
});

test("a file over the ceiling is refused before anything is signed", async () => {
  const { api, workspaceId, appId } = await freshApp(API_BASE_S3);
  // The :3002 instance runs with MAX_UPLOAD_MB=64.
  const response = await api.post(direct(workspaceId, appId), {
    data: { fileName: "huge.mov", mime: "video/quicktime", size: 200 * MIB },
  });
  expect(response.status()).toBe(413);
  expect(await response.text()).toContain("too large");
});

test("an abandoned multipart upload can be aborted", async () => {
  // Not tidiness: object stores bill for the parts of an incomplete upload and
  // those parts do not show up in an ordinary listing, so an upload nobody
  // finished is a charge nobody can see.
  const { api, workspaceId, appId, tableId } = await freshApp(API_BASE_S3);
  const base = direct(workspaceId, appId);
  const ticket = await api.post(base, {
    data: {
      fileName: "abandoned.mov",
      mime: "video/quicktime",
      size: 20 * MIB,
      typeId: tableId,
    },
  });
  expect(ticket.ok()).toBeTruthy();
  const { key, uploadId } = (await ticket.json()) as MultipartTicket;

  const aborted = await api.post(`${base}/abort`, { data: { key, uploadId } });
  expect(aborted.status()).toBe(204);

  // Completing it afterwards must fail rather than produce a partial object.
  const late = await api.post(`${base}/complete`, {
    data: { key, uploadId, parts: [{ partNumber: 1, etag: '"x"' }], name: "abandoned.mov" },
  });
  expect(late.ok()).toBe(false);
});

test("a deployment on local disk says so, and the client falls back", async () => {
  // The :3001 instance stores files locally. The ticket route must refuse in a
  // way the client can distinguish from a real failure — 409, "we store files
  // locally" — because falling back on any error would paper over a size or
  // permission refusal by retrying through a path with different limits.
  const { api, workspaceId, appId } = await freshApp();
  const response = await api.post(direct(workspaceId, appId), {
    data: { fileName: "x.bin", mime: "application/octet-stream", size: 10 },
  });
  expect(response.status()).toBe(409);
});
