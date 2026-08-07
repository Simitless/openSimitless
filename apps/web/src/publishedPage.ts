import { EMBED_ID_ATTR, EMBED_KIND_ATTR, isEmbedKind } from "@simitless/plugin-sdk/client";

/**
 * B27 — reading a published page's body into things a stranger can be shown.
 *
 * Inside the app an embed is rendered by the editor's own node view, against
 * the reader's permissions. On a public page there is no editor and no reader
 * to have permissions, so the body is split into prose and embeds and each
 * embed is drawn from what the workspace **published separately** — the
 * server hands over a token per embed it is willing to stand behind, and an
 * embed with no token draws nothing.
 *
 * Splitting rather than rewriting the HTML in place: the prose is inserted as
 * HTML (it is server-sanitised on save), and building an embed's markup by
 * string concatenation into that same HTML would put a token inside a string
 * nobody is checking any more.
 */
export type PageSegment =
  | { kind: "html"; html: string }
  | { kind: "embed"; embed: string; id: string };

/** `<div data-embed="perspective" data-embed-id="psp_1"></div>`, loosely. */
const EMBED_DIV =
  /<div\b[^>]*\bdata-embed\s*=\s*["']([^"']*)["'][^>]*\bdata-embed-id\s*=\s*["']([^"']*)["'][^>]*>\s*<\/div>/gi;

/**
 * Split a stored body into prose runs and the embeds between them.
 *
 * A regex rather than `DOMParser` because this has to be testable without a
 * DOM and produce the same answer in both — and because the shape it is
 * looking for is fixed by `packages/plugin-sdk/src/embed.ts`, which is the
 * contract the sanitiser enforces on the way in. Anything that does not match
 * that shape stays prose, which is the safe direction: an unrecognised div is
 * rendered as the empty div it is, never as an embed.
 */
export function splitPageBody(body: string): PageSegment[] {
  const segments: PageSegment[] = [];
  let cursor = 0;
  EMBED_DIV.lastIndex = 0;
  let match = EMBED_DIV.exec(body);
  while (match !== null) {
    const [whole, kind, id] = match;
    if (isEmbedKind(kind ?? "") && id) {
      if (match.index > cursor)
        segments.push({ kind: "html", html: body.slice(cursor, match.index) });
      segments.push({ kind: "embed", embed: kind as string, id });
      cursor = match.index + whole.length;
    }
    match = EMBED_DIV.exec(body);
  }
  if (cursor < body.length) segments.push({ kind: "html", html: body.slice(cursor) });
  return segments;
}

/**
 * The URL a published embed is drawn from.
 *
 * `?embed=1` is the existing public-perspective embed mode (it drops the page
 * chrome and the attribution, which belong to a document rather than to a
 * panel inside one), so a page embed and an iframe a maker pastes into their
 * own site render identically. Returns null when the server gave no token,
 * which is how an embed of something the workspace never published draws
 * nothing rather than an error.
 */
export function embedSrc(
  embeds: Record<string, string> | undefined,
  segment: { embed: string; id: string },
): string | null {
  const token = embeds?.[`${segment.embed}:${segment.id}`];
  return token ? `/p/${encodeURIComponent(token)}?embed=1` : null;
}

/** The attribute names, re-exported so a caller need not import two modules. */
export { EMBED_ID_ATTR, EMBED_KIND_ATTR };
