import DOMPurify from "dompurify";
import {
  RICHTEXT_EMBED_ATTRS,
  RICHTEXT_LINK_ATTRS,
  RICHTEXT_SCHEMES,
  RICHTEXT_TAGS,
} from "./allowlist";

/**
 * Rich text, cleaned again at the moment it becomes DOM.
 *
 * The server sanitises every write (`index.ts`), and for a long time the
 * browser trusted that and handed stored HTML straight to
 * `dangerouslySetInnerHTML`. That made "every write" a promise every *insert
 * path* had to keep — and the v1 importer did not: it wrote record values
 * without the plugin's `normalize`, so an export carrying `<img onerror>` in a
 * rich-text field became script on public pages. The importer is fixed; this
 * is what makes the next such path a data-quality bug instead of an XSS.
 *
 * Why DOMPurify here and not the server's `sanitize-html`: the latter is built
 * for Node (it pulls in `postcss` and friends) and DOMPurify is built on the
 * browser's own parser, which is the parser that will read the result — so
 * there is no gap between what was checked and what is rendered. The two
 * share `allowlist.ts`, so they agree on what survives.
 */

/**
 * DOMPurify's own default pattern, narrowed to our schemes. The trailing
 * alternatives are what keep a relative link (`/p/…`, `#section`) working —
 * `sanitize-html` allows those too — while anything shaped like `scheme:` must
 * be one of ours, which is what rules out `javascript:` and `data:`.
 */
export const URI_PATTERN = new RegExp(
  `^(?:(?:${RICHTEXT_SCHEMES.join("|")}):|[^a-z]|[a-z+.\\-]+(?:[^a-z+.\\-:]|$))`,
  "i",
);

export const RENDER_CONFIG = {
  ALLOWED_TAGS: RICHTEXT_TAGS,
  ALLOWED_ATTR: [...RICHTEXT_LINK_ATTRS, ...RICHTEXT_EMBED_ATTRS],
  // Only the three embed attributes, not `data-*` wholesale: an attribute the
  // server would have dropped has no business appearing here.
  ALLOW_DATA_ATTR: false,
  ALLOWED_URI_REGEXP: URI_PATTERN,
};

/** Text with nothing in it a parser could read as markup. */
function asText(html: string): string {
  return html.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

/**
 * HTML that is safe to hand to `dangerouslySetInnerHTML`.
 *
 * Fails closed. DOMPurify with no DOM to work in (a server render, a test with
 * no environment) returns its input **unchanged** — a sanitiser that quietly
 * becomes the identity function. Here that case shows the markup as text
 * instead: ugly, and never executable.
 */
export function sanitizeForRender(html: string): string {
  if (!DOMPurify.isSupported) return asText(html);
  return DOMPurify.sanitize(html, RENDER_CONFIG);
}
