import type { ReactNode } from "react";

/**
 * B20 — search-hit highlighting (legacy tools/client/highlightSearch.js,
 * minus the English-only Snowball stemming: search is prefix-based tsvector
 * now, so prefix token matching mirrors what actually matched).
 */

const SPECIALS = /[.*+?^${}()|[\]\\]/g;

/** Case-insensitive OR-regexp over the query's tokens, or null when empty. */
export function buildHighlightRegexp(query: string): RegExp | null {
  const tokens = query
    .split(/\s+/)
    .map((token) => token.trim().replace(SPECIALS, "\\$&"))
    .filter((token) => token.length > 0);
  if (tokens.length === 0) return null;
  return new RegExp(`(${tokens.join("|")})`, "gi");
}

/** The text with query tokens wrapped in <mark>. */
export function Highlight({ text, query }: { text: string; query: string }): ReactNode {
  const regexp = buildHighlightRegexp(query);
  if (!regexp) return text;
  const parts = text.split(regexp);
  if (parts.length === 1) return text;
  return parts.map((part, index) =>
    index % 2 === 1 ? (
      <mark key={index} className="rounded-sm bg-yellow-200 px-0 dark:bg-yellow-700/60">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}
