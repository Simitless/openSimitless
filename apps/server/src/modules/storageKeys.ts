/**
 * Where an uploaded file lives, and turning a stored URL back into it.
 *
 * ## The shape
 *
 *     <workspaceId>/<appId>/<typeId>/<name>-<8 hex>.<ext>   a record's file
 *     <workspaceId>/<appId>/<name>-<8 hex>.<ext>            an app's own asset
 *     <workspaceId>/<name>-<8 hex>.<ext>                    a workspace asset
 *
 * Foldered rather than flat, decided while there was no production data to
 * migrate — the flat `<workspaceId>/<uuid>-<name>` it replaces said nothing
 * about what an object was or what it belonged to. A bucket was a single
 * directory of millions of uuid-prefixed names per workspace, so "how much is
 * this app storing", "export everything under this table" and "what is this
 * file" all needed the database to answer a question about the filesystem.
 * Under a tree they are a prefix. Flattening a tree later is easy; rebuilding
 * one from flat keys is not.
 *
 * **Depth varies on purpose.** Not every upload belongs to a record: an app
 * icon belongs to the app, a workspace icon to the workspace. Padding those
 * with a placeholder segment would put a lie in the path for the sake of a
 * fixed depth, and a prefix does not need one — `<ws>/<app>/` covers the app's
 * own assets and all of its tables alike.
 *
 * ## Why the record id is not in the path
 *
 * The obvious shape is `…/<typeId>/<entryId>_<name>`, and it cannot be built.
 * A file is uploaded from a form *before* the record is saved — on a create
 * there is no entry id yet, and inventing one would mean either reserving ids
 * ahead of a write or uploading to a staging area and moving the object when
 * the record lands. The second is what it would take, and it is worse than it
 * sounds: the stored URL would change after the move, and stored URLs are
 * embedded in rich-text bodies, exports, notifications and share pages. A
 * rewrite pass over all of those is a far bigger risk than the tidiness buys.
 *
 * So the table is as deep as the path goes, and the random suffix — not the
 * entry id — is what makes two uploads of `scan.pdf` two different objects.
 *
 * ## Reading one back
 *
 * `storageKeyPartsOf` is the inverse of `put`, and the one function here that
 * can do real damage if it is loose: a URL that parses to the wrong key
 * deletes somebody else's file. So it is deliberately narrow — only the two
 * URL shapes `storage.put` returns, anchored end to end, every segment
 * decoded and then checked. Anything else returns null, which every caller
 * treats as "not ours to delete". Refusing to parse is always safe; guessing
 * is not.
 *
 * It still accepts the **flat** two-segment shape, because URLs stored before
 * this change name real objects and must keep resolving and keep being
 * deletable. Nothing writes that shape any more.
 */

/** The pieces a key is built from. `scope` is what precedes the file name. */
export interface StorageKeyParts {
  workspaceId: string;
  /** Everything after the workspace and before the file name; may be empty. */
  scope: string[];
  fileName: string;
}

/** Ids and file names are single path segments — never nested, never `..`. */
const SEGMENT = /^[A-Za-z0-9._-]+$/;

/**
 * One path segment we are willing to write or read.
 *
 * `.` and `..` are excluded separately because they *pass* the pattern — dots
 * are legal in a file name — and mean "somewhere else" to every filesystem
 * that will ever see them.
 */
function isSafeSegment(segment: string): boolean {
  return SEGMENT.test(segment) && segment !== "." && segment !== "..";
}

/**
 * `/files/<key>` (local driver) or `/api/workspaces/<ws>/files/<rest>` (S3,
 * whose client-facing URL goes through the presign-redirect route so stored
 * links never expire).
 */
const LOCAL = /^\/files\/([^?#]+)$/;
const PRESIGNED = /^\/api\/workspaces\/([^/?#]+)\/files\/([^?#]+)$/;

/** Deeper than `<ws>/<app>/<type>/<file>` is not a shape we write. */
const MAX_SEGMENTS = 4;

/**
 * Split a key into checked segments, or null.
 *
 * Decoding happens per segment and the segment rule is applied *after* it,
 * which is the only order that is safe: `%2e%2e` passes any pattern written
 * against the raw string and IS `..` by the time it reaches a filesystem, and
 * a `%2f` decoded before the split would invent a directory boundary.
 */
function partsFromKey(key: string): StorageKeyParts | null {
  const raw = key.split("/");
  if (raw.length < 2 || raw.length > MAX_SEGMENTS) return null;
  const segments: string[] = [];
  for (const encoded of raw) {
    let segment: string;
    try {
      segment = decodeURIComponent(encoded);
    } catch {
      return null; // a malformed escape is not a file we wrote
    }
    if (!isSafeSegment(segment)) return null;
    segments.push(segment);
  }
  const [workspaceId, ...rest] = segments as [string, ...string[]];
  const fileName = rest.pop() as string;
  return { workspaceId, scope: rest, fileName };
}

/** The stored object a URL names, or null when it names none we own. */
export function storageKeyPartsOf(url: unknown): StorageKeyParts | null {
  if (typeof url !== "string" || url === "") return null;
  const presigned = PRESIGNED.exec(url);
  if (presigned) return partsFromKey(`${presigned[1] as string}/${presigned[2] as string}`);
  const local = LOCAL.exec(url);
  return local ? partsFromKey(local[1] as string) : null;
}

/** The `<workspaceId>/…/<fileName>` key a URL names, or null. */
export function storageKeyOf(url: unknown): string | null {
  const parts = storageKeyPartsOf(url);
  return parts ? [parts.workspaceId, ...parts.scope, parts.fileName].join("/") : null;
}

/**
 * A file name somebody can read in a bucket listing, and that no other upload
 * will collide with.
 *
 * The original name is kept — standardised, not replaced — because the reason
 * to folder files at all is that a human or a script may one day have to work
 * out what is in there. `invoice-scan-3f9a2b1c.pdf` says what it is; the
 * `<uuid>-Facture n°3 (final).pdf` it replaces said only that it exists, and
 * needed percent-encoding in every URL it appeared in.
 *
 * The random suffix goes *after* the name rather than before it so a listing
 * sorts by what the file is. Eight hex characters is 4 billion per name, and
 * a collision needs the same name twice in the same table to begin with.
 */
export function standardiseFileName(original: string, random = randomSuffix()): string {
  const trimmed = (original ?? "").trim();
  const dot = trimmed.lastIndexOf(".");
  // A leading dot is a dotfile, not an extension: `.gitignore` has no name.
  const hasExtension = dot > 0 && dot < trimmed.length - 1;
  const base = slug(hasExtension ? trimmed.slice(0, dot) : trimmed).slice(0, 80) || "file";
  const extension = hasExtension ? slug(trimmed.slice(dot + 1)).slice(0, 16) : "";
  return extension ? `${base}-${random}.${extension}` : `${base}-${random}`;
}

/**
 * Lowercase, ASCII, one separator. Accents are folded rather than dropped, so
 * `Résumé final.pdf` becomes `resume-final`, not `r-sum-final`. A name with
 * nothing ASCII in it at all (`报告.pdf`) folds to empty and the caller falls
 * back to `file` — the suffix still makes it unique.
 */
function slug(text: string): string {
  return text
    .normalize("NFKD")
    .replaceAll(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "");
}

function randomSuffix(): string {
  return crypto.randomUUID().replaceAll("-", "").slice(0, 8);
}

/**
 * The key an upload should be stored under.
 *
 * `appId` and `typeId` are what the client knows at upload time, and are
 * omitted rather than faked when it does not: an app icon has no table, and a
 * workspace icon has no app. A type without its app is dropped rather than
 * used, because `<ws>/<type>/` is a path nothing could ever purge by app.
 *
 * Ids are checked against the segment rule before they reach a path: these
 * arrive from a request, and one must never be able to introduce a `/` or a
 * `..`. An app or table id that fails is dropped, so the file lands one level
 * shallower — never in a place the caller did not ask for. A workspace id that
 * fails throws instead, because there is no shallower place than the workspace
 * and writing to the uploads root is not a thing to do quietly.
 */
export function buildStorageKey(
  scope: { workspaceId: string; appId?: string | undefined; typeId?: string | undefined },
  originalName: string,
  random?: string,
): string {
  if (!isSafeSegment(scope.workspaceId)) throw new Error("unusable workspace id for a storage key");
  const segments = [scope.workspaceId];
  if (scope.appId && isSafeSegment(scope.appId)) {
    segments.push(scope.appId);
    if (scope.typeId && isSafeSegment(scope.typeId)) segments.push(scope.typeId);
  }
  return [...segments, standardiseFileName(originalName, random)].join("/");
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
