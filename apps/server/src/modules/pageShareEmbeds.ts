import { EMBED_ID_ATTR, EMBED_KIND_ATTR, isEmbedKind } from "@simitless/plugin-sdk";

/**
 * Which embeds in a published page's body may show live data — and the answer
 * is never "because the page is published".
 *
 * ## A page share grants prose, not data
 *
 * The embed host inside the app resolves an embed against *the viewer's*
 * permissions and never trusts the document (see `PageEmbeds.tsx`). That rule
 * already fails safe for a stranger: an anonymous reader can list nothing, so
 * every embed would render "not available". Publishing must not weaken it, and
 * the temptation is obvious — resolve embeds as the *author*, so the page looks
 * the way its author sees it. That would mean publishing a page silently
 * republished every row the author could read, which is how a link to a
 * how-to guide becomes a data breach.
 *
 * So the rule here is composition, not delegation: **an embed renders publicly
 * only if the thing embedded is itself published.** A perspective carries a
 * filter, that filter is already the authorization boundary for its own public
 * share (`/public/p/:token`), and a page embedding it simply points at that
 * existing grant. Publishing the page adds no access; it only arranges access
 * somebody already granted deliberately.
 *
 * A `table` or `dashboard` embed therefore never renders publicly. That is not
 * an omission to fill in later — a whole table has no filter standing between
 * it and a stranger, which is exactly why `perspective_shares` exists. The
 * maker's route to publishing table data is the one that already exists: make a
 * perspective, share it, embed that.
 */

/** An embed found in authored HTML. */
export interface FoundEmbed {
  kind: string;
  id: string;
}

/**
 * Read the embeds out of a body without parsing it as a document.
 *
 * The body is already sanitized on write, and the sanitiser only lets these two
 * attributes through on an embed node, so a regex over the stored HTML is
 * enough to enumerate them. We are reading ids to look them up, not deciding
 * anything from the markup's shape.
 */
export function findEmbeds(html: string): FoundEmbed[] {
  const found: FoundEmbed[] = [];
  const tag = /<[^>]+>/g;
  const kindAttr = new RegExp(`${EMBED_KIND_ATTR}="([^"]*)"`);
  const idAttr = new RegExp(`${EMBED_ID_ATTR}="([^"]*)"`);
  for (const match of html.matchAll(tag)) {
    const kind = kindAttr.exec(match[0])?.[1];
    const id = idAttr.exec(match[0])?.[1];
    if (kind && id && isEmbedKind(kind)) found.push({ kind, id });
  }
  return found;
}

/**
 * Map each embed in the body to the public token that already publishes it, or
 * leave it out. The client renders what is in the map and shows "not available"
 * for everything else, so an id that is absent here is inert.
 *
 * `publishedPerspectives` is the set this page's workspace has actually shared
 * — the caller reads it from `perspective_shares`, which is the only place a
 * public grant can come from.
 */
export function publicEmbedTokens(
  body: string,
  publishedPerspectives: Map<string, string>,
): Record<string, string> {
  const tokens: Record<string, string> = {};
  for (const embed of findEmbeds(body)) {
    // Only perspectives, and only ones already published in their own right.
    if (embed.kind !== "perspective") continue;
    const token = publishedPerspectives.get(embed.id);
    if (token) tokens[`${embed.kind}:${embed.id}`] = token;
  }
  return tokens;
}
