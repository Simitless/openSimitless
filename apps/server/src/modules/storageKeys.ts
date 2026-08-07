/**
 * Turning a stored file URL back into the storage key it came from.
 *
 * Nothing in this platform deleted an uploaded object before this; the
 * driver had `put` and `presignGet` and nothing else, so purging a workspace
 * removed its rows and left every file behind forever. Deletion needs the
 * inverse of `put`, and that inverse is the one function here that can do real
 * damage if it is loose: a URL that parses to the wrong key deletes somebody
 * else's file.
 *
 * So it is deliberately narrow. Only the two shapes `storage.put` actually
 * returns are recognised, both are anchored end to end, and anything else —
 * an absolute URL, a path with a traversal segment, a shape from some future
 * driver — returns null, which the caller treats as "not ours to delete".
 * Refusing to parse is always safe; guessing is not.
 */

/** The pieces a key is built from: `<workspaceId>/<fileName>`. */
export interface StorageKeyParts {
  workspaceId: string;
  fileName: string;
}

/** Ids and file names are single path segments — never nested, never `..`. */
const SEGMENT = /^[A-Za-z0-9._-]+$/;

/**
 * `/files/<ws>/<name>` (local driver) or
 * `/api/workspaces/<ws>/files/<name>` (S3, whose client-facing URL goes
 * through the presign-redirect route so stored links never expire).
 */
const LOCAL = /^\/files\/([^/]+)\/([^/?#]+)$/;
const PRESIGNED = /^\/api\/workspaces\/([^/]+)\/files\/([^/?#]+)$/;

/** The stored object a URL names, or null when it names none we own. */
export function storageKeyPartsOf(url: unknown): StorageKeyParts | null {
  if (typeof url !== "string" || url === "") return null;
  const match = LOCAL.exec(url) ?? PRESIGNED.exec(url);
  if (!match) return null;
  const workspaceId = match[1] as string;
  // The S3 route percent-encodes the file name; the local one does not, and a
  // name that never needed encoding is unchanged by decoding it.
  let fileName: string;
  try {
    fileName = decodeURIComponent(match[2] as string);
  } catch {
    // A malformed escape is not a file we wrote.
    return null;
  }
  // Re-checked after decoding, which is the only order that is safe: `%2e%2e`
  // passes the pattern above and is `..` by the time it reaches a filesystem.
  if (!SEGMENT.test(workspaceId) || !SEGMENT.test(fileName)) return null;
  if (workspaceId === "." || workspaceId === ".." || fileName === "." || fileName === "..")
    return null;
  return { workspaceId, fileName };
}

/** The driver-level key for a stored URL, or null when it names none. */
export function storageKeyOf(url: unknown): string | null {
  const parts = storageKeyPartsOf(url);
  return parts ? `${parts.workspaceId}/${parts.fileName}` : null;
}

/**
 * Every file URL reachable inside a record's stored values.
 *
 * File fields store `{url, name, size, mime, thumb?}` — one object or an array
 * of them — and a thumbnail is a second object to delete. Rather than ask each
 * plugin, this walks the value looking for `url` strings that parse as ours,
 * which also covers a field kind that starts carrying files later without this
 * having to learn its name. Anything that does not parse is skipped, so a
 * `url` field holding `https://example.com` is never mistaken for an upload.
 *
 * It looks at `url` KEYS and not at string values, which is a real limit and
 * currently costs nothing: no shipped field kind stores one of our urls as a
 * bare string. Richtext is the one that looks like it should — but the
 * sanitiser's allowlist has no `img`, so a picture cannot be embedded in a body
 * at all (`field-richtext/index.ts`). The day it can, this has to search
 * strings too, and the sweep's reference check (`liveFileUrls.ts`) is what
 * makes searching more safe rather than dangerous.
 */
export function fileUrlsIn(value: unknown, found: Set<string> = new Set()): Set<string> {
  if (Array.isArray(value)) {
    for (const item of value) fileUrlsIn(item, found);
    return found;
  }
  if (!value || typeof value !== "object") return found;
  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (key === "url" && typeof nested === "string" && storageKeyOf(nested)) found.add(nested);
    else if (nested && typeof nested === "object") fileUrlsIn(nested, found);
  }
  return found;
}
