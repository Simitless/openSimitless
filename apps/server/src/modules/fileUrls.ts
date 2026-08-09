import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../config";

/**
 * Signed, expiring URLs for uploaded files.
 *
 * A stored file is reached one of two ways depending on the driver:
 * `/files/<workspaceId>/<path>` (local disk, served by @fastify/static) or
 * `/api/workspaces/<workspaceId>/files/<path>` (S3, redirecting to a fresh
 * presigned GET). Both are authorised the same two ways: a logged-in member of
 * the workspace, OR a valid signed token — so public/portal/share pages can
 * expose an image to a logged-out viewer for a bounded time without opening
 * storage to the world.
 *
 * **Both shapes, which is a fix.** This module used to sign only `/files/…`,
 * and the S3 redirect route was behind plain membership. So on an S3
 * deployment a guest on a public app, a portal end-user or anyone opening a
 * share link got a 401 where an image should be: the config and the rows
 * travelled fine, every picture in them 403'd. It went unnoticed because the
 * S3 driver had no test coverage — every file spec ran on local disk.
 *
 * The signature is over `${workspaceId}/${fileName}:${exp}`, HMAC-SHA256 with
 * the auth secret, and is deliberately the same payload for both shapes: the
 * thing being authorised is "this object, until then", not "this URL". One
 * `verifyFileSig` therefore serves both routes.
 *
 * `fileName` is everything below the workspace, which since files are foldered
 * per app and table is usually `<appId>/<typeId>/<name>`. It is signed and
 * compared **decoded**, on both sides, so the token does not depend on which
 * characters a client happened to escape.
 */
const DEFAULT_TTL_SECONDS = 10 * 60; // 10 minutes — enough to render a page

/** The S3 driver's client-facing prefix, as `storage.urlFor` writes it. */
const API_FILES = /^\/api\/workspaces\/([^/?#]+)\/files\/([^?#]+)$/;
/** The local driver's. */
const STATIC_FILES = /^\/files\/([^/?#]+)\/([^?#]+)$/;

function sign(workspaceId: string, fileName: string, exp: number): string {
  return createHmac("sha256", env.BETTER_AUTH_SECRET)
    .update(`${workspaceId}/${fileName}:${exp}`)
    .digest("base64url");
}

/**
 * A signed URL valid for `ttlSeconds`. `nowSeconds` is injected so callers
 * stamp the time (kept testable / deterministic).
 *
 * `base` decides which route the signed URL points at, defaulting to the local
 * driver's. It is passed rather than read from the storage driver so this
 * module stays pure — and so a signed URL always matches the URL it was
 * derived from, rather than whichever driver happens to be configured when the
 * signing runs. A deployment that switched drivers still has old rows.
 */
export function signFileUrl(
  workspaceId: string,
  fileName: string,
  nowSeconds: number,
  ttlSeconds: number = DEFAULT_TTL_SECONDS,
  base: "static" | "api" = "static",
): string {
  const exp = Math.floor(nowSeconds) + ttlSeconds;
  const sig = sign(workspaceId, fileName, exp);
  // Per segment: `encodeURIComponent` over the whole thing would turn the
  // folder separators into `%2F` and address a file that does not exist.
  const encoded = fileName.split("/").map(encodeURIComponent).join("/");
  const workspace = encodeURIComponent(workspaceId);
  const path =
    base === "api"
      ? `/api/workspaces/${workspace}/files/${encoded}`
      : `/files/${workspace}/${encoded}`;
  return `${path}?exp=${exp}&sig=${sig}`;
}

/** Verify a signed file request: signature matches and not expired. */
export function verifyFileSig(
  workspaceId: string,
  fileName: string,
  exp: string | undefined,
  sig: string | undefined,
  nowSeconds: number,
): boolean {
  if (!exp || !sig) return false;
  const expNum = Number(exp);
  if (!Number.isFinite(expNum) || expNum < Math.floor(nowSeconds)) return false;
  const expected = sign(workspaceId, fileName, expNum);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Rewrite the `url` of any file-shaped field value (`{ url, name, ... }` whose
 * url is one of our stored shapes) to a signed URL, so a logged-out
 * public/portal/share viewer can load it. Non-file values pass through
 * untouched. Mutates a shallow copy of each row's data.
 */
export function signFileUrlsInRows<T extends { data: Record<string, unknown> }>(
  rows: T[],
  nowSeconds: number,
  ttlSeconds?: number,
): T[] {
  return rows.map((row) => {
    let changed = false;
    const data = { ...row.data };
    for (const [key, value] of Object.entries(data)) {
      const signed = signIfStoredFile(value, nowSeconds, ttlSeconds);
      if (signed !== value) {
        data[key] = signed;
        changed = true;
      }
    }
    return changed ? { ...row, data } : row;
  });
}

/**
 * Sign a stored URL, whichever driver wrote it, keeping its own shape.
 *
 * Deliberately does NOT consult the configured driver: a deployment that moved
 * from local disk to S3 still has rows holding `/files/…`, and re-pointing
 * those at the S3 route would sign a URL for an object that is not there. The
 * URL says which route it belongs to; that is the answer.
 */
function signStoredUrl(url: unknown, nowSeconds: number, ttlSeconds?: number): string | null {
  if (typeof url !== "string") return null;
  const api = API_FILES.exec(url);
  const match = api ?? STATIC_FILES.exec(url);
  if (!match) return null;
  const workspaceId = decodeURIComponent(match[1] as string);
  let fileName: string;
  try {
    fileName = decodeURIComponent(match[2] as string);
  } catch {
    return null; // a malformed escape is not a URL we wrote
  }
  return signFileUrl(workspaceId, fileName, nowSeconds, ttlSeconds, api ? "api" : "static");
}

function signIfStoredFile(value: unknown, nowSeconds: number, ttlSeconds?: number): unknown {
  if (!value || typeof value !== "object") return value;
  const meta = value as Record<string, unknown>;
  const signed = signStoredUrl(meta.url, nowSeconds, ttlSeconds);
  if (!signed) return value;
  // B13: the image thumbnail rides beside the main url and needs its own
  // signature — an unsigned thumb would 403 for every logged-out viewer.
  const thumb = meta.thumb as Record<string, unknown> | undefined;
  const signedThumb = thumb ? signStoredUrl(thumb.url, nowSeconds, ttlSeconds) : null;
  return {
    ...meta,
    url: signed,
    ...(signedThumb ? { thumb: { ...thumb, url: signedThumb } } : {}),
  };
}

/**
 * Sign the stored URLs inside an app-config bag (currently `iconUrl`) so a
 * viewer who is NOT a workspace member — a guest on a public app, a portal
 * end-user — can actually load the branding image. Without this the config
 * travels fine but every such image 403s.
 */
export function signConfigFileUrls(
  config: unknown,
  nowSeconds: number,
  ttlSeconds?: number,
): unknown {
  if (!config || typeof config !== "object") return config;
  const bag = config as Record<string, unknown>;
  const iconUrl = signStoredUrl(bag.iconUrl, nowSeconds, ttlSeconds);
  return iconUrl ? { ...bag, iconUrl } : config;
}
