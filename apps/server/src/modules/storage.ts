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
  put(workspaceId: string, fileName: string, bytes: Buffer, mime: string): Promise<StoredFile>;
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
}

export const uploadsRoot = path.resolve(env.UPLOADS_DIR);

const localDriver: StorageDriver = {
  kind: "local",
  async put(workspaceId, fileName, bytes) {
    const directory = path.join(uploadsRoot, workspaceId);
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, fileName), bytes);
    return { url: `/files/${workspaceId}/${fileName}` };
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
  const objectUrl = (key: string) => `${endpoint}/${env.S3_BUCKET}/${key}`;

  return {
    kind: "s3",
    async put(workspaceId, fileName, bytes, mime) {
      const key = `${workspaceId}/${fileName}`;
      const response = await client.fetch(objectUrl(key), {
        method: "PUT",
        headers: { "Content-Type": mime, "Content-Length": String(bytes.byteLength) },
        body: bytes,
      });
      if (!response.ok)
        throw new Error(`S3 PUT failed: ${response.status} ${await response.text()}`);
      // Client-facing URL goes through our presign-redirect route so links
      // never expire in stored entry data and membership stays enforced.
      return { url: `/api/workspaces/${workspaceId}/files/${encodeURIComponent(fileName)}` };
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
