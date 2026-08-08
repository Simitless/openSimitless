import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { AwsClient } from "aws4fetch";
import { env } from "../config";

export interface StoredFile {
  /** URL the client should store/use (local static path or presign-redirect route). */
  url: string;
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
  /** S3 only: a fresh presigned GET url for a stored object key. */
  presignGet?(key: string): Promise<string>;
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
    return { url: `/files/${encodeKey(key)}` };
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
      // Client-facing URL goes through our presign-redirect route so links
      // never expire in stored entry data and membership stays enforced. The
      // workspace stays a route param — it is what the route authorises on —
      // and the rest of the key is the object below it.
      const slash = key.indexOf("/");
      const workspaceId = key.slice(0, slash);
      return { url: `/api/workspaces/${workspaceId}/files/${encodeKey(key.slice(slash + 1))}` };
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
