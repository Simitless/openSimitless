import { EMBED_ID_ATTR, EMBED_KIND_ATTR, EMBED_TYPE_ATTR } from "@simitless/plugin-sdk";

/**
 * What a stored rich-text value may contain — the one list both sanitisers
 * read.
 *
 * There are two because there are two places the HTML is dangerous: the
 * server cleans it on every write (`sanitize-html`, in `index.ts`), and the
 * browser cleans it again before `dangerouslySetInnerHTML` (`DOMPurify`, in
 * `render.ts`), since a value can reach the table without having been written
 * through the plugin at all — the audit that added the second pass found one
 * that had. Two libraries, one allowlist: if each file kept its own, the day
 * somebody allowed `<table>` on the server the browser would start deleting
 * tables from documents, and the fix would be to loosen the browser's copy by
 * hand.
 */
export const RICHTEXT_TAGS = [
  "p",
  "br",
  "strong",
  "em",
  "u",
  "s",
  "a",
  "ul",
  "ol",
  "li",
  "h1",
  "h2",
  "h3",
  "h4",
  "blockquote",
  "pre",
  "code",
  "hr",
  // M60 P2 — the embed node. The server only keeps it through `embedTransform`.
  "div",
];

export const RICHTEXT_LINK_ATTRS = ["href", "target", "rel"];

export const RICHTEXT_EMBED_ATTRS = [EMBED_KIND_ATTR, EMBED_ID_ATTR, EMBED_TYPE_ATTR];

/** Link schemes; a relative URL has none and is allowed by both sanitisers. */
export const RICHTEXT_SCHEMES = ["http", "https", "mailto"];
