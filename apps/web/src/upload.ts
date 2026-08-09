import { ApiError } from "./api";

/**
 * Sending a file to storage, the short way round.
 *
 * The old path posted the file to our own server, which held all of it in
 * memory and forwarded it to the bucket. That works for an avatar and cannot
 * work for what this platform is actually asked to hold — customers
 * collaborate on video and 3D assets running to gigabytes. Here the browser
 * talks to the bucket directly and the server only says "yes, under this key".
 *
 * Three things this has to get right, and they are all failure modes rather
 * than features:
 *
 * - **Resume the part, not the file.** A 4 GB upload that dies at 95% must
 *   not start over. Parts are independent, so a failed one is retried alone.
 * - **Don't melt the connection.** Parts go a few at a time. Firing 600
 *   requests at once does not make anything faster and does make browsers and
 *   proxies behave strangely.
 * - **Tidy up.** An abandoned multipart upload is billed for and invisible in
 *   an ordinary bucket listing, so a failure aborts it rather than walking
 *   away.
 *
 * When the deployment stores files locally there is nothing to presign, the
 * ticket route says so, and this falls back to the ordinary POST — which is
 * what keeps a self-hoster on disk working exactly as before.
 */

export interface UploadedFile {
  url: string;
  name: string;
  size: number;
  mime: string;
}

export interface UploadOptions {
  /** 0…1. Called often enough to animate, not so often it thrashes React. */
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
}

type Ticket =
  | { mode: "put"; key: string; url: string; uploadUrl: string; headers: Record<string, string> }
  | {
      mode: "multipart";
      key: string;
      url: string;
      uploadId: string;
      partSize: number;
      partCount: number;
    };

/** How many parts are in flight at once. */
const CONCURRENCY = 4;

/** Attempts per part, including the first. Parts fail for transient reasons. */
const PART_ATTEMPTS = 3;

async function postJson<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    ...(signal ? { signal } : {}),
  });
  if (!response.ok) throw new ApiError(response.status, await errorTextOf(response));
  return response.json() as Promise<T>;
}

async function errorTextOf(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: string };
    return body.error ?? `request failed (${response.status})`;
  } catch {
    return `request failed (${response.status})`;
  }
}

/**
 * Upload one file and return what to store on the record.
 *
 * `appId` is required for the direct path because the ticket route is
 * app-scoped — that is what puts it behind the per-app access check. Without
 * one (a workspace icon) this uses the proxy upload, which is the right
 * trade: those files are small and rare.
 */
export async function uploadFile(
  workspaceId: string,
  file: File,
  scope: { appId?: string; typeId?: string },
  options: UploadOptions = {},
): Promise<UploadedFile> {
  if (!scope.appId) return proxyUpload(workspaceId, file, scope, options);

  const base = `/api/workspaces/${workspaceId}/applications/${scope.appId}/files/direct`;
  let ticket: Ticket;
  try {
    ticket = await postJson<Ticket>(
      base,
      {
        fileName: file.name,
        mime: file.type || "application/octet-stream",
        size: file.size,
        ...(scope.typeId ? { typeId: scope.typeId } : {}),
      },
      options.signal,
    );
  } catch (error) {
    // 409 is the deployment saying "we store files locally", which is a
    // configuration, not a failure. Anything else — a size refusal, a
    // permission refusal — is a real answer and must not be papered over by
    // quietly retrying through a path with different limits.
    if (error instanceof ApiError && error.status === 409)
      return proxyUpload(workspaceId, file, scope, options);
    throw error;
  }

  if (ticket.mode === "put") {
    await putWhole(ticket, file, options);
    return complete(base, ticket.key, undefined, [], file, options);
  }

  const parts = await putParts(base, ticket, file, options);
  return complete(base, ticket.key, ticket.uploadId, parts, file, options);
}

/** The single-request path, for files small enough not to need cutting up. */
async function putWhole(
  ticket: Extract<Ticket, { mode: "put" }>,
  file: File,
  options: UploadOptions,
): Promise<void> {
  const response = await fetch(ticket.uploadUrl, {
    method: "PUT",
    headers: ticket.headers,
    body: file,
    ...(options.signal ? { signal: options.signal } : {}),
  });
  if (!response.ok) throw new ApiError(response.status, `upload failed (${response.status})`);
  options.onProgress?.(1);
}

/**
 * The multipart path: a bounded pool of workers pulling part numbers off a
 * shared counter.
 *
 * A worker pool rather than `Promise.all` over every part, because "all" of a
 * 100 GB file is 6,400 simultaneous requests. Progress counts *completed*
 * parts: `fetch` gives no upload progress events, so a part is 0% or 100% and
 * a large file is smooth anyway because it has many parts.
 */
async function putParts(
  base: string,
  ticket: Extract<Ticket, { mode: "multipart" }>,
  file: File,
  options: UploadOptions,
): Promise<{ partNumber: number; etag: string }[]> {
  const results: { partNumber: number; etag: string }[] = [];
  let next = 1;
  let done = 0;

  const worker = async () => {
    for (;;) {
      const partNumber = next++;
      if (partNumber > ticket.partCount) return;
      const start = (partNumber - 1) * ticket.partSize;
      const blob = file.slice(start, Math.min(start + ticket.partSize, file.size));
      results.push({ partNumber, etag: await sendPart(base, ticket, partNumber, blob, options) });
      done += 1;
      options.onProgress?.(done / ticket.partCount);
    }
  };

  try {
    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, ticket.partCount) }, () => worker()),
    );
  } catch (error) {
    // Leaving the parts behind would be a charge nobody can see: incomplete
    // multipart uploads are billed and do not appear in a bucket listing.
    // Best-effort — the original failure is the one worth reporting.
    void postJson(`${base}/abort`, { key: ticket.key, uploadId: ticket.uploadId }).catch(() => {});
    throw error;
  }
  return results;
}

/**
 * One part, retried on its own.
 *
 * The URL is signed per attempt rather than once: a part that starts an hour
 * into a large upload would otherwise present a signature minted before the
 * first byte moved, and expire for a reason that has nothing to do with it.
 */
async function sendPart(
  base: string,
  ticket: Extract<Ticket, { mode: "multipart" }>,
  partNumber: number,
  blob: Blob,
  options: UploadOptions,
): Promise<string> {
  let lastError: unknown;
  for (let attempt = 0; attempt < PART_ATTEMPTS; attempt++) {
    try {
      const { url } = await postJson<{ url: string }>(
        `${base}/part`,
        { key: ticket.key, uploadId: ticket.uploadId, partNumber },
        options.signal,
      );
      const response = await fetch(url, {
        method: "PUT",
        body: blob,
        ...(options.signal ? { signal: options.signal } : {}),
      });
      if (!response.ok)
        throw new ApiError(response.status, `part ${partNumber} failed (${response.status})`);
      const etag = response.headers.get("etag");
      // Without the ETag the part cannot be named at completion. It is a
      // CORS-exposed header, so an empty one usually means the bucket's CORS
      // configuration is missing `ExposeHeaders: ETag` — a real setup error
      // worth saying plainly rather than failing as "upload broken".
      if (!etag)
        throw new Error(
          `part ${partNumber} returned no ETag — the bucket's CORS configuration must expose the ETag header`,
        );
      return etag;
    } catch (error) {
      if (options.signal?.aborted) throw error;
      lastError = error;
    }
  }
  throw lastError;
}

/** Tell the server the bytes are there; it reads the object back and answers. */
async function complete(
  base: string,
  key: string,
  uploadId: string | undefined,
  parts: { partNumber: number; etag: string }[],
  file: File,
  options: UploadOptions,
): Promise<UploadedFile> {
  options.onProgress?.(1);
  return postJson<UploadedFile>(
    `${base}/complete`,
    { key, ...(uploadId ? { uploadId } : {}), parts, name: file.name },
    options.signal,
  );
}

/** The original path: through our server. Local storage, and icons. */
async function proxyUpload(
  workspaceId: string,
  file: File,
  scope: { appId?: string; typeId?: string },
  options: UploadOptions,
): Promise<UploadedFile> {
  const body = new FormData();
  body.append("file", file);
  const path = scope.appId
    ? `/api/workspaces/${workspaceId}/applications/${scope.appId}/files${
        scope.typeId ? `?typeId=${encodeURIComponent(scope.typeId)}` : ""
      }`
    : `/api/workspaces/${workspaceId}/files`;
  const response = await fetch(path, {
    method: "POST",
    body,
    ...(options.signal ? { signal: options.signal } : {}),
  });
  if (!response.ok) throw new ApiError(response.status, await errorTextOf(response));
  options.onProgress?.(1);
  return response.json() as Promise<UploadedFile>;
}
