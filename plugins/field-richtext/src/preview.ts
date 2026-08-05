import { EMBED_ID_ATTR, EMBED_KIND_ATTR } from "@simitless/plugin-sdk";

/**
 * M60 P2 — what an embed looks like in a two-line table cell.
 *
 * A cell preview cannot render live data, and an embed is stored as an *empty*
 * `<div>` — so a page body that is mostly embeds would preview as blank, which
 * reads as an empty page rather than a dense one. Each node becomes a word
 * saying what is there instead.
 *
 * Doing this with a regex is safe here, and only here, because the input is
 * **stored** HTML: the server rebuilt every embed from its own parse
 * (`index.ts`), so a match can only be a node whose kind came from the closed
 * set and whose id is structurally an id. Nothing from the input reaches the
 * output — an unrecognised kind produces nothing rather than echoing what it
 * matched, so this stays true even if the two files ever disagree.
 */
const EMBED_LABEL: Record<string, string> = {
  table: "▦ table",
  perspective: "◫ view",
  dashboard: "📊 dashboard",
};

const EMBED_RE = new RegExp(
  `<div ${EMBED_KIND_ATTR}="([a-z]+)" ${EMBED_ID_ATTR}="[^"]*"></div>`,
  "g",
);

export function previewHtml(html: string): string {
  return html.replaceAll(EMBED_RE, (_whole, kind: string) => {
    const label = EMBED_LABEL[kind];
    return label ? `<em>${label}</em>` : "";
  });
}
