/**
 * Fuzzy string matching for the CSV import column→field auto-mapping.
 *
 * Ported from the legacy platform's `tools/likeliness.js` (itself adapted from
 * perak/fuzzy-search): word-wise Levenshtein distance with an automatic
 * distance ceiling, so "E-mail address" still finds the "Email" field but
 * "beer" never maps to "wife".
 */

/** Classic Levenshtein edit distance. */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(previous[j]! + 1, current[j - 1]! + 1, previous[j - 1]! + cost);
    }
    previous = current;
  }
  return previous[b.length]!;
}

/**
 * Distance between two word lists: each query word contributes its distance
 * to the closest candidate word, **relative to the word length** — one edit
 * on "EMAIL" (0.2) is a far better match than three on "NAME" (0.75), which
 * absolute distances can't see. Word order does not matter — "First name"
 * matches "Name (first)". (The legacy `levenshteinDistanceExt` pooled
 * absolute pairwise distances, which let short/noisy words misrank
 * candidates; the relative per-word form fixes that while keeping the idea.)
 */
function wordsDistance(wordsA: string[], wordsB: string[]): number {
  let total = 0;
  for (const a of wordsA) {
    let best = Number.POSITIVE_INFINITY;
    for (const b of wordsB) {
      best = Math.min(best, levenshtein(a, b) / Math.max(a.length, b.length));
    }
    total += best;
  }
  return total;
}

const words = (text: string): string[] =>
  text
    .toUpperCase()
    .split(/[\s_./-]+/)
    .filter((word) => word !== "");

/**
 * The candidate most similar to `query`, or null when nothing is close
 * enough. The ceiling keeps the legacy auto rule's 0.7 constant (found by
 * trial and error there, held up in production), reinterpreted as a
 * relative distance: each query word may be at most 70% different from its
 * best candidate word, on average.
 */
export function mostSimilar<T>(
  query: string,
  candidates: T[],
  nameOf: (candidate: T) => string,
): T | null {
  const queryWords = words(query);
  if (queryWords.length === 0) return null;
  const maxDistance = 0.7 * queryWords.length;
  let best: T | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const candidate of candidates) {
    const candidateWords = words(nameOf(candidate));
    if (candidateWords.length === 0) continue;
    const distance = wordsDistance(queryWords, candidateWords);
    if (distance < bestDistance && distance < maxDistance) {
      bestDistance = distance;
      best = candidate;
    }
  }
  return best;
}
