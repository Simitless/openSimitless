import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../config";

/**
 * Signed, expiring URLs for uploaded files (local driver).
 *
 * Uploads are served from `/files/<workspaceId>/<path>`. That path is
 * authorised two ways (see app.ts): a logged-in member of the workspace (their
 * session cookie), OR a valid signed token — so public/portal/share pages can
 * expose an image to logged-out viewers for a bounded time without opening the
 * whole uploads directory to the world. The signature is over
 * `${workspaceId}/${fileName}:${exp}`, HMAC-SHA256 with the auth secret.
 *
 * `fileName` is everything below the workspace, which since files are foldered
 * per app and table is usually `<appId>/<typeId>/<name>`. It is signed and
 * compared **decoded**, on both sides, so the token does not depend on which
 * characters a client happened to escape.
 */
const DEFAULT_TTL_SECONDS = 10 * 60; // 10 minutes — enough to render a page

function sign(workspaceId: string, fileName: string, exp: number): string {
  return createHmac("sha256", env.BETTER_AUTH_SECRET)
    .update(`${workspaceId}/${fileName}:${exp}`)
    .digest("base64url");
}

/**
 * A signed `/files/...` URL valid for `ttlSeconds`. `nowSeconds` is injected so
 * callers stamp the time (kept testable / deterministic).
 */
export function signFileUrl(
  workspaceId: string,
  fileName: string,
  nowSeconds: number,
  ttlSeconds: number = DEFAULT_TTL_SECONDS,
): string {
  const exp = Math.floor(nowSeconds) + ttlSeconds;
  const sig = sign(workspaceId, fileName, exp);
  // Per segment: `encodeURIComponent` over the whole thing would turn the
  // folder separators into `%2F` and address a file that does not exist.
  const encoded = fileName.split("/").map(encodeURIComponent).join("/");
  return `/files/${encodeURIComponent(workspaceId)}/${encoded}?exp=${exp}&sig=${sig}`;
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
 * url is a local `/files/...` path) to a signed URL, so a logged-out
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
      const signed = signIfLocalFile(value, nowSeconds, ttlSeconds);
      if (signed !== value) {
        data[key] = signed;
        changed = true;
      }
    }
    return changed ? { ...row, data } : row;
  });
}

function signLocalUrl(url: unknown, nowSeconds: number, ttlSeconds?: number): string | null {
  if (typeof url !== "string" || !url.startsWith("/files/")) return null;
  // /files/<workspaceId>/<fileName> (fileName may itself contain no slash).
  const rest = url.slice("/files/".length).split("?")[0] ?? "";
  const slash = rest.indexOf("/");
  if (slash <= 0) return null;
  const workspaceId = rest.slice(0, slash);
  const fileName = decodeURIComponent(rest.slice(slash + 1));
  return signFileUrl(workspaceId, fileName, nowSeconds, ttlSeconds);
}

function signIfLocalFile(value: unknown, nowSeconds: number, ttlSeconds?: number): unknown {
  if (!value || typeof value !== "object") return value;
  const meta = value as Record<string, unknown>;
  const signed = signLocalUrl(meta.url, nowSeconds, ttlSeconds);
  if (!signed) return value;
  // B13: the image thumbnail rides beside the main url and needs its own
  // signature — an unsigned thumb would 403 for every logged-out viewer.
  const thumb = meta.thumb as Record<string, unknown> | undefined;
  const signedThumb = thumb ? signLocalUrl(thumb.url, nowSeconds, ttlSeconds) : null;
  return {
    ...meta,
    url: signed,
    ...(signedThumb ? { thumb: { ...thumb, url: signedThumb } } : {}),
  };
}

/**
 * Sign the `/files` URLs inside an app-config bag (currently `iconUrl`) so a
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
  const iconUrl = bag.iconUrl;
  if (typeof iconUrl !== "string" || !iconUrl.startsWith("/files/")) return config;
  const rest = iconUrl.slice("/files/".length).split("?")[0] ?? "";
  const slash = rest.indexOf("/");
  if (slash <= 0) return config;
  return {
    ...bag,
    iconUrl: signFileUrl(
      rest.slice(0, slash),
      decodeURIComponent(rest.slice(slash + 1)),
      nowSeconds,
      ttlSeconds,
    ),
  };
}
