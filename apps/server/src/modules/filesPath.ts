/**
 * Reading `/files/<workspaceId>/<fileName>` out of a request URL, once, in the
 * one form both the authoriser and the file server agree on.
 *
 * ## Why this exists
 *
 * The local driver's uploads are served by @fastify/static, and the `/files`
 * hook in `app.ts` decides who may read them from the workspace segment. That
 * hook used to take the first segment of the *decoded, un-normalised* path,
 * and the static handler then normalised the same path its own way. So
 * `/files/<myWs>/..%2f<victimWs>/<file>` was authorised as `<myWs>` — the
 * caller is a member, pass — and served as `<victimWs>/<file>`: any member of
 * any workspace could read another workspace's uploads by naming them. Two
 * parsers of one path is the bug; making either of them smarter would only
 * move the disagreement somewhere else.
 *
 * So there is one parser, and it **refuses** rather than normalises. Anything
 * that would mean something different after a second decode, a normalise, or a
 * trip through a Windows path API is not a path this platform ever minted, and
 * answering 404 for it costs nobody a legitimate file. The static handler is
 * then held to serve exactly the path this function returned
 * (`servesAuthorisedPath`), so even a future change in how @fastify/static,
 * find-my-way or `send` read a URL cannot reopen the gap silently — it would
 * surface as a 404, not as somebody else's file.
 *
 * Deliberately looser than `storageKeys.ts`'s segment rule: that one guards
 * *deletes* and only has to match names `standardiseFileName` mints, whereas
 * reading has to keep serving whatever names were stored before it existed.
 * What is refused here is exactly the set of things that change a path's
 * meaning, and nothing else.
 */

export interface FilesPath {
  workspaceId: string;
  /** Everything below the workspace, decoded, `/`-separated — what `signFileUrl` signs. */
  fileName: string;
}

const PREFIX = "/files/";

/**
 * A decoded segment we are willing to hand to a filesystem.
 *
 * - `.` / `..` — traversal, the reason this file exists.
 * - `/` — only reachable as `%2f`, i.e. a directory boundary the authoriser
 *   did not see.
 * - `\` — a separator to Windows and to some normalisers; never in a name we
 *   mint.
 * - `%` — after one decode, a literal percent means the client encoded one:
 *   `%252e` is `%2e` here and `.` to anything that decodes again. Refusing it
 *   is what makes "decoded once" true for every reader downstream.
 * - control characters, NUL included — truncate or confuse path APIs.
 */
function isServableSegment(segment: string): boolean {
  if (segment === "" || segment === "." || segment === "..") return false;
  for (const char of segment) {
    const code = char.charCodeAt(0);
    if (char === "/" || char === "\\" || char === "%" || code < 0x20 || code === 0x7f) return false;
  }
  return true;
}

/**
 * The workspace and file a `/files/…` request URL names, or null when it names
 * nothing we would serve. Takes the raw `request.url`, query string and all.
 */
export function parseFilesPath(url: string): FilesPath | null {
  if (!url.startsWith(PREFIX)) return null;
  const rawPath = url.slice(PREFIX.length).split(/[?#]/, 1)[0] ?? "";
  // Split BEFORE decoding: a `%2f` decoded first would invent a boundary, and
  // the segment it hid is exactly the one an attacker wants unchecked.
  const raw = rawPath.split("/");
  if (raw.length < 2) return null;
  const segments: string[] = [];
  for (const encoded of raw) {
    let segment: string;
    try {
      segment = decodeURIComponent(encoded);
    } catch {
      return null; // a malformed escape is not a file we stored
    }
    if (!isServableSegment(segment)) return null;
    segments.push(segment);
  }
  const [workspaceId, ...rest] = segments as [string, ...string[]];
  return { workspaceId, fileName: rest.join("/") };
}

/**
 * Whether the path @fastify/static is about to serve is the one the `/files`
 * hook authorised.
 *
 * `pathname` is what the static handler resolved (`'/' + params['*']`, decoded
 * by the router); `url` is the raw request URL the hook parsed. They agree for
 * every URL `parseFilesPath` accepts — this check exists so that if they ever
 * stop agreeing, the answer is a 404 rather than a file from the wrong place.
 */
export function servesAuthorisedPath(pathname: string, url: string): boolean {
  const parsed = parseFilesPath(url);
  return parsed !== null && pathname === `/${parsed.workspaceId}/${parsed.fileName}`;
}
