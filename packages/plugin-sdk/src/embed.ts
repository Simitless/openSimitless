import { ENTITY_ID_RE } from "./index";

/**
 * M60 P2 — how an embed is written into a page's stored HTML.
 *
 * This is the one contract two halves of the platform have to agree on
 * exactly: the editor writes these attributes, and the server's sanitiser
 * decides whether to keep them. They are in the SDK rather than in either
 * half because a disagreement between them is not a bug that shows up as a
 * crash — it is an embed that silently disappears on save, or worse, an
 * attribute the editor never writes but the sanitiser happily stores.
 *
 * The chosen shape is a `<div>` with two data attributes and no content:
 *
 *     <div data-embed="table" data-embed-id="typ_01j…"></div>
 *
 * A `div` because it is a block, empty because the render comes from live
 * data rather than from anything cached in the document, and data attributes
 * because they survive `sanitize-html` as ordinary allowlisted attributes
 * without needing a custom parser.
 */

/**
 * What a page body can hold.
 *
 * A **closed set, matching exactly what this build renders**. The roadmap's
 * embed table also lists `record` and `page`; they are not here because they
 * are not built, and a kind the sanitiser accepts but nothing can render is a
 * node that survives a save and then shows as a hole. Both need UI this slice
 * does not have — a record needs a picker, a page link needs backlinks on the
 * target — so they join the set when they join the renderer, which is a
 * one-line change here.
 *
 * The reverse case is already covered: a body written by a *newer* build
 * naming a kind this one does not know loses that node on the next save,
 * deliberately, rather than being kept in a shape a reader would mistake for
 * intact.
 */
export type EmbedKind = "table" | "perspective" | "dashboard";

export const EMBED_KINDS: readonly EmbedKind[] = ["table", "perspective", "dashboard"];

export const EMBED_KIND_ATTR = "data-embed";
export const EMBED_ID_ATTR = "data-embed-id";

export function isEmbedKind(value: unknown): value is EmbedKind {
  return typeof value === "string" && (EMBED_KINDS as readonly string[]).includes(value);
}

export interface EmbedTarget {
  kind: EmbedKind;
  id: string;
}

/**
 * Read an embed out of a tag's attributes, or `null` if it is not one.
 *
 * Both halves go through here, which is the point. The sanitiser runs this on
 * **every write**, on HTML that reached it from an API client rather than from
 * our editor — so "looks like an embed" has to mean a kind from the closed set
 * above and an id that is structurally an id, not merely two attributes with
 * the right names. Anything else is not a malformed embed to be repaired; it
 * is somebody else's markup, and it goes.
 */
export function parseEmbedAttrs(attribs: Record<string, string>): EmbedTarget | null {
  const kind = attribs[EMBED_KIND_ATTR];
  const id = attribs[EMBED_ID_ATTR];
  if (!isEmbedKind(kind) || typeof id !== "string" || !ENTITY_ID_RE.test(id)) return null;
  return { kind, id };
}

/** The attributes for one embed — the only place they are spelled out. */
export function embedAttrs(target: EmbedTarget): Record<string, string> {
  return { [EMBED_KIND_ATTR]: target.kind, [EMBED_ID_ATTR]: target.id };
}
