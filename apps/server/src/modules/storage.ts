import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { AwsClient } from "aws4fetch";
import { env } from "../config";

export interface StoredFile {
  /** URL the client should store/use (local static path or presign-redirect route). */
  url: string;
}

/** One part of a multipart upload, as the store identified it. */
export interface UploadedPart {
  partNumber: number;
  /** The store's own checksum of the part. Completion is refused without it. */
  etag: string;
}

/** What a stored object turned out to be, read back from the store. */
export interface ObjectHead {
  size: number;
  mime: string;
}

/**
 * Presigning the browser→bucket path. S3-only; see `modules/directUpload.ts`.
 *
 * Every method takes the key the *server* minted. None of them accepts a key
 * from a client, which is the whole security property: a presigned URL grants
 * a write to one named object and nothing else.
 */
export interface DirectUploadDriver {
  /** A URL the browser may PUT the whole file to, with the headers it must send. */
  presignPut(
    key: string,
    mime: string,
    ttlSeconds: number,
  ): Promise<{ url: string; headers: Record<string, string> }>;
  /** Begin a multipart upload; the id ties its parts together. */
  createMultipart(key: string, mime: string): Promise<string>;
  /** A URL for one part. Parts are numbered from 1, as S3 numbers them. */
  presignPart(
    key: string,
    uploadId: string,
    partNumber: number,
    ttlSeconds: number,
  ): Promise<string>;
  /** Assemble the parts into the object. Order is by part number, not arrival. */
  completeMultipart(key: string, uploadId: string, parts: UploadedPart[]): Promise<void>;
  /**
   * Discard an unfinished upload and its parts.
   *
   * Not merely tidy: object stores bill for the parts of an incomplete
   * multipart upload, and they are invisible in an ordinary listing, so an
   * abandoned one is a charge nobody can see. Also set the bucket's
   * `AbortIncompleteMultipartUpload` lifecycle rule — this call covers the
   * client that tidies up after itself, and the rule covers the browser that
   * was closed mid-upload.
   */
  abortMultipart(key: string, uploadId: string): Promise<void>;
  /** What is actually stored under a key, or null when nothing is. */
  head(key: string): Promise<ObjectHead | null>;
}

export interface StorageDriver {
  readonly kind: "local" | "s3";
  /**
   * Store bytes under a `<workspaceId>/…/<fileName>` key and return the URL to
   * put in a record.
   *
   * The key is the whole address, nested or not — a driver does not compose one
   * out of parts, because `buildStorageKey` is where the shape is decided and
   * two places deciding it is how they come to disagree. Everything a driver
   * still needs (which workspace, how deep) it reads off the key.
   */
  put(key: string, bytes: Buffer, mime: string): Promise<StoredFile>;
  /**
   * The URL a record should store for this key.
   *
   * Split out of `put` because a direct upload never calls `put` — the bytes
   * go to the bucket without us — and the URL it records has to be identical
   * to the one the proxy path would have produced. Two ways of writing a file
   * that disagree about how to address it afterwards is the kind of thing
   * that works in every test and breaks one customer's old records.
   */
  urlFor(key: string): string;
  /** S3 only: a fresh presigned GET url for a stored object key. */
  presignGet?(key: string): Promise<string>;
  /**
   * S3 only: the browser uploads straight to the bucket.
   *
   * Optional on the interface, and absent on the local driver, because there
   * is nothing to presign when the "bucket" is a directory on our own disk —
   * a browser cannot write to it without going through us. Callers check for
   * the method and fall back to the proxy upload, which is what keeps a
   * self-hoster on local disk working unchanged.
   *
   * See `modules/directUpload.ts` for why multipart rather than one PUT.
   */
  direct?: DirectUploadDriver;
  /**
   * Delete one stored object by its `<workspaceId>/<fileName>` key.
   *
   * The inverse of `put`, and until now the platform had no such thing:
   * purging a workspace removed its rows and left every uploaded file where
   * it was, forever. Keys reach here only from `storageKeyOf`, which refuses
   * anything that is not a shape `put` wrote — a loose parse here would be a
   * delete of somebody else's object.
   *
   * **Idempotent.** An object that is already gone is a success, not an
   * error: the sweep retries, and a retry after a partial failure must be
   * able to finish rather than jam on the half it already did.
   */
  remove(key: string): Promise<void>;
  /**
   * Delete every object under a `<workspaceId>/` prefix.
   *
   * Purging a workspace orphans every file it ever held, and both drivers
   * already store them under that one prefix — so this is one operation
   * rather than a row per file, and it does not need the rows it is about to
   * delete in order to know what to delete. Idempotent, like `remove`.
   */
  removePrefix(prefix: string): Promise<void>;
}

export const uploadsRoot = path.resolve(env.UPLOADS_DIR);

/**
 * Percent-encode a key for a URL without encoding its separators.
 *
 * `encodeURIComponent` on a whole key turns every `/` into `%2F`, which is a
 * different path — @fastify/static and S3 both read it as one long file name.
 * Names minted by `standardiseFileName` need no encoding at all; this is here
 * for the legacy ones that do, and for the ids, which are ours but still
 * arrive from a request.
 */
function encodeKey(key: string): string {
  return key.split("/").map(encodeURIComponent).join("/");
}

const localDriver: StorageDriver = {
  kind: "local",
  async put(key, bytes) {
    const target = path.resolve(uploadsRoot, key);
    // The key comes from `buildStorageKey`, which checks every segment — but
    // this is a write to a path assembled from request data, so it is checked
    // again here rather than trusted across a module boundary.
    if (!target.startsWith(`${uploadsRoot}${path.sep}`)) {
      throw new Error(`refusing to write outside the uploads root: ${key}`);
    }
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, bytes);
    return { url: this.urlFor(key) };
  },
  urlFor(key) {
    return `/files/${encodeKey(key)}`;
  },
  async removePrefix(prefix) {
    const target = path.resolve(uploadsRoot, prefix);
    // Never the uploads root itself: an empty or malformed prefix must not
    // become "delete every workspace's files".
    if (target === uploadsRoot || !target.startsWith(`${uploadsRoot}${path.sep}`)) {
      throw new Error(`refusing to delete the uploads root: ${prefix}`);
    }
    await rm(target, { recursive: true, force: true });
  },
  async remove(key) {
    const target = path.resolve(uploadsRoot, key);
    // Belt and braces over `storageKeyOf`'s own refusal of traversal: a path
    // that resolves outside the uploads root is never ours to unlink, and the
    // cost of checking twice on a delete path is nothing.
    if (target !== uploadsRoot && !target.startsWith(`${uploadsRoot}${path.sep}`)) {
      throw new Error(`refusing to delete outside the uploads root: ${key}`);
    }
    await rm(target, { force: true });
  },
};

function s3Driver(): StorageDriver {
  const client = new AwsClient({
    accessKeyId: env.S3_ACCESS_KEY_ID ?? "",
    secretAccessKey: env.S3_SECRET_ACCESS_KEY ?? "",
    region: env.S3_REGION,
    service: "s3",
  });
  const endpoint = (env.S3_ENDPOINT ?? "https://s3.amazonaws.com").replace(/\/$/, "");
  // Encoded here, once, so every verb addresses an object the same way — a
  // PUT that encoded and a DELETE that did not would leak every file whose
  // name needed escaping, and nothing would report it.
  const objectUrl = (key: string) => `${endpoint}/${env.S3_BUCKET}/${encodeKey(key)}`;

  return {
    kind: "s3",
    async put(key, bytes, mime) {
      const response = await client.fetch(objectUrl(key), {
        method: "PUT",
        headers: { "Content-Type": mime, "Content-Length": String(bytes.byteLength) },
        body: bytes,
      });
      if (!response.ok)
        throw new Error(`S3 PUT failed: ${response.status} ${await response.text()}`);
      return { url: this.urlFor(key) };
    },
    urlFor(key) {
      // Client-facing URL goes through our presign-redirect route so links
      // never expire in stored entry data and membership stays enforced. The
      // workspace stays a route param — it is what the route authorises on —
      // and the rest of the key is the object below it.
      const slash = key.indexOf("/");
      const workspaceId = key.slice(0, slash);
      return `/api/workspaces/${workspaceId}/files/${encodeKey(key.slice(slash + 1))}`;
    },
    async removePrefix(prefix) {
      // S3 has no directory to delete, so the prefix is listed and its keys
      // removed. Paged, because a workspace can hold more than one page of
      // objects and a partial listing would leave the rest behind silently.
      let token: string | undefined;
      do {
        const listUrl = new URL(`${endpoint}/${env.S3_BUCKET}`);
        listUrl.searchParams.set("list-type", "2");
        listUrl.searchParams.set("prefix", prefix);
        if (token) listUrl.searchParams.set("continuation-token", token);
        const listed = await client.fetch(listUrl.toString(), { method: "GET" });
        if (!listed.ok) throw new Error(`S3 LIST failed: ${listed.status} ${await listed.text()}`);
        const xml = await listed.text();
        for (const match of xml.matchAll(/<Key>([^<]+)<\/Key>/g)) {
          const key = match[1];
          // Belt and braces: only keys actually under the prefix, whatever the
          // listing returned.
          if (key?.startsWith(prefix)) await this.remove(key);
        }
        const next = /<NextContinuationToken>([^<]+)<\/NextContinuationToken>/.exec(xml);
        token = next?.[1];
      } while (token);
    },
    async remove(key) {
      const response = await client.fetch(objectUrl(key), { method: "DELETE" });
      // S3 answers 204 for a key that was never there, which is the
      // idempotence the sweep relies on. 404 is included for the
      // S3-compatible stores that answer that way instead.
      if (!response.ok && response.status !== 404)
        throw new Error(`S3 DELETE failed: ${response.status} ${await response.text()}`);
    },
    direct: {
      async presignPut(key, mime, ttlSeconds) {
        const url = new URL(objectUrl(key));
        url.searchParams.set("X-Amz-Expires", String(ttlSeconds));
        // Content-Type is a SIGNED header, so the browser must send exactly
        // this one. That is deliberate: an unsigned content type lets the
        // uploader decide how the object is served back, and a presigned URL
        // is a capability we hand out — it should grant one write of one
        // thing, not a choice about what that thing claims to be.
        const signed = await client.sign(
          new Request(url, { method: "PUT", headers: { "Content-Type": mime } }),
          { aws: { signQuery: true, allHeaders: true } },
        );
        return { url: signed.url, headers: { "Content-Type": mime } };
      },

      async createMultipart(key, mime) {
        const response = await client.fetch(`${objectUrl(key)}?uploads=`, {
          method: "POST",
          headers: { "Content-Type": mime },
        });
        if (!response.ok)
          throw new Error(
            `S3 CreateMultipartUpload failed: ${response.status} ${await response.text()}`,
          );
        const xml = await response.text();
        const uploadId = /<UploadId>([^<]+)<\/UploadId>/.exec(xml)?.[1];
        if (!uploadId) throw new Error("S3 CreateMultipartUpload returned no UploadId");
        return uploadId;
      },

      async presignPart(key, uploadId, partNumber, ttlSeconds) {
        const url = new URL(objectUrl(key));
        url.searchParams.set("partNumber", String(partNumber));
        url.searchParams.set("uploadId", uploadId);
        url.searchParams.set("X-Amz-Expires", String(ttlSeconds));
        const signed = await client.sign(new Request(url, { method: "PUT" }), {
          aws: { signQuery: true },
        });
        return signed.url;
      },

      async completeMultipart(key, uploadId, parts) {
        // Sorted by part number, not by the order the client finished them:
        // parts upload in parallel and arrive out of order, and S3 assembles
        // the object in the order this document lists. Getting it wrong
        // produces a file that is the right size and shredded inside — which
        // no status code reports and only opening the asset reveals.
        const body =
          "<CompleteMultipartUpload>" +
          [...parts]
            .sort((a, b) => a.partNumber - b.partNumber)
            .map(
              (part) =>
                `<Part><PartNumber>${part.partNumber}</PartNumber><ETag>${part.etag}</ETag></Part>`,
            )
            .join("") +
          "</CompleteMultipartUpload>";
        const response = await client.fetch(`${objectUrl(key)}?uploadId=${uploadId}`, {
          method: "POST",
          headers: { "Content-Type": "application/xml" },
          body,
        });
        const text = await response.text();
        if (!response.ok)
          throw new Error(`S3 CompleteMultipartUpload failed: ${response.status} ${text}`);
        // S3 can answer 200 and then report a failure in the body — the
        // response streams while the assembly runs, so the status line is
        // written before the outcome is known. Treating 200 as success is the
        // classic way to record a URL for an object that does not exist.
        if (/<Error>/.test(text))
          throw new Error(`S3 CompleteMultipartUpload failed in-body: ${text.slice(0, 300)}`);
      },

      async abortMultipart(key, uploadId) {
        const response = await client.fetch(`${objectUrl(key)}?uploadId=${uploadId}`, {
          method: "DELETE",
        });
        // Idempotent like `remove`: an upload already gone is the state we
        // wanted, and the caller is often already handling another failure.
        if (!response.ok && response.status !== 404)
          throw new Error(
            `S3 AbortMultipartUpload failed: ${response.status} ${await response.text()}`,
          );
      },

      async head(key) {
        const response = await client.fetch(objectUrl(key), { method: "HEAD" });
        if (response.status === 404) return null;
        if (!response.ok) throw new Error(`S3 HEAD failed: ${response.status}`);
        return {
          size: Number(response.headers.get("content-length") ?? 0),
          mime: response.headers.get("content-type") ?? "application/octet-stream",
        };
      },
    },

    async presignGet(key) {
      const url = new URL(objectUrl(key));
      url.searchParams.set("X-Amz-Expires", String(env.S3_SIGNED_URL_TTL));
      const signed = await client.sign(new Request(url, { method: "GET" }), {
        aws: { signQuery: true },
      });
      return signed.url;
    },
  };
}

export const storage: StorageDriver = env.S3_BUCKET ? s3Driver() : localDriver;
