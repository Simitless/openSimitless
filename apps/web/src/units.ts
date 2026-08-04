/**
 * B34 — design sizes that follow the reader's text size.
 *
 * Tailwind's own scale is entirely in `rem`, so `html { font-size: 112.5% }`
 * moves every utility at once. The handful of sizes we set from JavaScript —
 * avatars and entity icons, which take a numeric `size` prop — are the
 * exception: expressed in pixels they stay exactly where they are while the
 * text beside them grows, which reads as a layout bug rather than a setting.
 *
 * `rem` is measured against the root, which is what the text-size preference
 * (and the reader's own browser default) moves, so one conversion keeps them
 * in proportion at every step. The divisor is 16 because that is the browser's
 * default root size, which makes this a no-op for anyone who never changes it.
 */
export function remSize(px: number): string {
  return `${px / 16}rem`;
}
