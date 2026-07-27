/**
 * Editable-slug helpers (legacy `urlid` + `pastid`). When a workspace/app slug
 * changes we keep the old one so links to it still resolve, and we guard
 * uniqueness against both current and past slugs.
 */

/** Read a `past_slugs` JSONB value as a clean string array. */
export function pastSlugsOf(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((s): s is string => typeof s === "string") : [];
}

/**
 * Compute the next `past_slugs` when a slug changes: retain the previous slug,
 * de-duplicate, and drop the incoming slug from the history (in case it was a
 * former slug being re-adopted).
 */
export function nextPastSlugs(
  currentSlug: string,
  currentPast: unknown,
  newSlug: string,
): string[] {
  const past = pastSlugsOf(currentPast);
  if (newSlug === currentSlug) return past;
  return Array.from(new Set([...past, currentSlug])).filter((slug) => slug !== newSlug);
}
