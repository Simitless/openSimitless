import type { Dirent } from "node:fs";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { AwsClient } from "aws4fetch";
import { env } from "../config";
import { escapeHtml } from "./html";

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
 * One object as a listing reported it.
 *
 * `lastModified` is the *store's* clock, not ours, and it is load-bearing: the
 * storage audit uses it to leave recently-written objects alone, because an
 * object written a minute ago may well be a direct upload whose record has not
 * been saved yet. A store whose clock is far from ours makes that window the
 * wrong length, which is a reason to keep the window generous rather than a
 * reason to use our own clock — we do not know when the bytes landed.
 */
export interface ListedObject {
  key: string;
  size: number;
  lastModified: Date;
}

/** A multipart upload that was begun and never finished or aborted. */
export interface PendingUpload {
  key: string;
  uploadId: string;
  initiated: Date;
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
  /**
   * Multipart uploads under a prefix that were begun and never finished.
   *
   * The counterpart to `abortMultipart`, and the only way to find the ones
   * nobody tidied up: an incomplete upload's parts are billed and do **not**
   * appear in `list`, so without this they are a charge that no listing, no
   * quota and no audit can see. The browser that was closed mid-upload never
   * calls `/direct/abort`, so this is the common case rather than the odd one.
   */
  listMultipart(prefix: string): Promise<PendingUpload[]>;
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
   * The bytes under a key, for the server's own use: attaching a file to an
   * email. Null when there is no such object, `"too-large"` when it is over
   * `maxBytes`, decided before it is read. An object here may be gigabytes.
   */
  read(key: string, maxBytes: number): Promise<Buffer | "too-large" | null>;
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
   * Every object under a prefix, with its size and age.
   *
   * An async iterable rather than an array because the caller decides how much
   * of it to hold: a workspace's listing is bounded by nothing but how many
   * files it has, and both S3 and a disk walk produce it in pages anyway. The
   * two callers — the quota measurement and the storage audit — both fold it
   * into counters as it arrives and never materialise the whole thing.
   *
   * A prefix that names nothing yields nothing. That is not an error: a
   * workspace that has never uploaded is indistinguishable from one whose
   * files are all gone, and both use zero bytes.
   */
  list(prefix: string): AsyncIterable<ListedObject>;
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

/**
 * Undo the escaping S3 applies to keys inside a listing's XML.
 *
 * Only matters for keys holding `&`, `<` or `>`, which `standardiseFileName`
 * never mints — but a listing is what tells a delete what to delete, and a key
 * read back as `a&amp;b` addresses a different object than `a&b`. S3 answers
 * 204 for a DELETE of a key that is not there, so getting this wrong looks
 * exactly like success while the object stays and keeps being billed.
 */
function unescapeXml(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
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
  async read(key, maxBytes) {
    const target = path.resolve(uploadsRoot, key);
    if (!target.startsWith(`${uploadsRoot}${path.sep}`)) return null;
    const info = await stat(target).catch(() => null);
    if (!info?.isFile()) return null;
    return info.size > maxBytes ? "too-large" : readFile(target);
  },
  urlFor(key) {
    return `/files/${encodeKey(key)}`;
  },
  async *list(prefix) {
    const root = path.resolve(uploadsRoot, prefix);
    // A prefix that escapes the uploads root would have this walk the disk. It
    // cannot arrive that way today — the only callers pass `<workspaceId>/` —
    // but a listing is how a delete decides what to delete, so it is checked
    // here rather than assumed to have been checked upstream.
    if (root !== uploadsRoot && !root.startsWith(`${uploadsRoot}${path.sep}`)) return;
    const walk = async function* (directory: string): AsyncGenerator<ListedObject> {
      let items: Dirent[];
      try {
        items = await readdir(directory, { withFileTypes: true });
      } catch {
        return; // never uploaded to, or removed under us mid-walk
      }
      for (const item of items) {
        const full = path.join(directory, item.name);
        if (item.isDirectory()) {
          yield* walk(full);
          continue;
        }
        const info = await stat(full).catch(() => null);
        if (!info?.isFile()) continue;
        yield {
          // Back to a storage key: relative to the uploads root, and with the
          // platform's separator normalised to the one keys are written with.
          key: path.relative(uploadsRoot, full).split(path.sep).join("/"),
          size: info.size,
          lastModified: info.mtime,
        };
      }
    };
    yield* walk(root);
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
    async read(key, maxBytes) {
      const response = await client.fetch(objectUrl(key), { method: "GET" });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`S3 GET failed: ${response.status}`);
      if (Number(response.headers.get("content-length") ?? 0) > maxBytes) {
        await response.body?.cancel();
        return "too-large";
      }
      const bytes = Buffer.from(await response.arrayBuffer());
      return bytes.byteLength > maxBytes ? "too-large" : bytes;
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
    async *list(prefix) {
      // Paged, because a workspace can hold more than one page of objects and
      // a partial listing would leave the rest behind silently — as a quota
      // that under-counts, or as a delete that misses half a purge.
      let token: string | undefined;
      do {
        const listUrl = new URL(`${endpoint}/${env.S3_BUCKET}`);
        listUrl.searchParams.set("list-type", "2");
        listUrl.searchParams.set("prefix", prefix);
        if (token) listUrl.searchParams.set("continuation-token", token);
        const listed = await client.fetch(listUrl.toString(), { method: "GET" });
        if (!listed.ok) throw new Error(`S3 LIST failed: ${listed.status} ${await listed.text()}`);
        const xml = await listed.text();
        for (const entry of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
          const chunk = entry[1] ?? "";
          const key = unescapeXml(/<Key>([^<]*)<\/Key>/.exec(chunk)?.[1] ?? "");
          // Belt and braces: only keys actually under the prefix, whatever the
          // listing returned.
          if (!key.startsWith(prefix)) continue;
          yield {
            key,
            size: Number(/<Size>(\d+)<\/Size>/.exec(chunk)?.[1] ?? 0),
            lastModified: new Date(/<LastModified>([^<]*)<\/LastModified>/.exec(chunk)?.[1] ?? 0),
          };
        }
        const next = /<NextContinuationToken>([^<]+)<\/NextContinuationToken>/.exec(xml);
        token = next?.[1];
      } while (token);
    },
    async removePrefix(prefix) {
      // S3 has no directory to delete, so the prefix is listed and its keys
      // removed one at a time.
      for await (const object of this.list(prefix)) await this.remove(object.key);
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
                `<Part><PartNumber>${part.partNumber}</PartNumber><ETag>${escapeHtml(part.etag)}</ETag></Part>`,
            )
            .join("") +
          "</CompleteMultipartUpload>";
        const response = await client.fetch(`${objectUrl(key)}?uploadId=${uploadId}`, {
          method: "POST",
          headers: { "Content-Type": "application/xml" },
          body,
        });
        const text = await response.text();
        if (!response.ok) {
          // `NoSuchUpload` means the upload id is gone: the parts expired
          // under `INCOMPLETE_UPLOAD_DAYS`, the bucket lifecycle rule swept
          // them, or somebody aborted it. That is the *client's* state being
          // stale, not the server failing — as a 500 it told the person
          // "internal error" when the honest answer is "start the upload
          // again", and it filled the operator's error log with something
          // they cannot fix.
          if (/NoSuchUpload/.test(text))
            throw Object.assign(new Error("this upload is no longer available — start it again"), {
              statusCode: 409,
            });
          throw Object.assign(
            new Error(`S3 CompleteMultipartUpload failed: ${response.status} ${text}`),
            // Anything else from the object store is the store's failure and
            // keeps its own status rather than borrowing ours.
            { statusCode: 502 },
          );
        }
        // S3 can answer 200 and then report a failure in the body — the
        // response streams while the assembly runs, so the status line is
        // written before the outcome is known. Treating 200 as success is the
        // classic way to record a URL for an object that does not exist.
        if (/<Error>/.test(text))
          throw Object.assign(
            new Error(`S3 CompleteMultipartUpload failed in-body: ${text.slice(0, 300)}`),
            { statusCode: /NoSuchUpload/.test(text) ? 409 : 502 },
          );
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

      async listMultipart(prefix) {
        // ListMultipartUploads pages on TWO markers, not one: uploads are
        // ordered by (key, uploadId), so resuming needs both or a key with
        // several pending uploads pages forever on the first of them.
        const pending: PendingUpload[] = [];
        let keyMarker: string | undefined;
        let uploadIdMarker: string | undefined;
        do {
          const listUrl = new URL(`${endpoint}/${env.S3_BUCKET}`);
          listUrl.searchParams.set("uploads", "");
          listUrl.searchParams.set("prefix", prefix);
          if (keyMarker) listUrl.searchParams.set("key-marker", keyMarker);
          if (uploadIdMarker) listUrl.searchParams.set("upload-id-marker", uploadIdMarker);
          const listed = await client.fetch(listUrl.toString(), { method: "GET" });
          if (!listed.ok)
            throw new Error(
              `S3 ListMultipartUploads failed: ${listed.status} ${await listed.text()}`,
            );
          const xml = await listed.text();
          for (const entry of xml.matchAll(/<Upload>([\s\S]*?)<\/Upload>/g)) {
            const chunk = entry[1] ?? "";
            const key = unescapeXml(/<Key>([^<]*)<\/Key>/.exec(chunk)?.[1] ?? "");
            const uploadId = /<UploadId>([^<]*)<\/UploadId>/.exec(chunk)?.[1] ?? "";
            if (!key.startsWith(prefix) || !uploadId) continue;
            pending.push({
              key,
              uploadId,
              initiated: new Date(/<Initiated>([^<]*)<\/Initiated>/.exec(chunk)?.[1] ?? 0),
            });
          }
          const truncated = /<IsTruncated>true<\/IsTruncated>/.test(xml);
          keyMarker = truncated
            ? (/<NextKeyMarker>([^<]*)<\/NextKeyMarker>/.exec(xml)?.[1] ?? undefined)
            : undefined;
          uploadIdMarker = truncated
            ? (/<NextUploadIdMarker>([^<]*)<\/NextUploadIdMarker>/.exec(xml)?.[1] ?? undefined)
            : undefined;
        } while (keyMarker);
        return pending;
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
