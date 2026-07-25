/**
 * Build a Postgres `to_tsquery` string that actually does PREFIX matching.
 *
 * `websearch_to_tsquery('simple', q || ':*')` silently drops the `:*` (it's
 * treated as punctuation), so "Tomat" matched nothing while "Tomato" worked —
 * the advertised type-ahead prefix search was a no-op. Instead we tokenise the
 * query ourselves and emit `token:*` lexemes joined with `&`, sanitised so the
 * result is always valid `to_tsquery` input (which otherwise throws on stray
 * operators).
 *
 * Returns null when the query has no usable tokens — callers then add no search
 * condition (an empty tsquery matches nothing, which is rarely what a blank-ish
 * query means).
 */
export function prefixTsquery(raw: string): string | null {
  const tokens = raw.toLowerCase().match(/[\p{L}\p{N}]+/gu);
  if (!tokens || tokens.length === 0) return null;
  return tokens.map((token) => `${token}:*`).join(" & ");
}
