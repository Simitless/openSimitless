/**
 * A stable colour for one person, in the notation the collaboration layer can
 * read.
 *
 * Six digits of hex, and not the `hsl()` this used to be. y-prosemirror
 * (and `@tiptap/y-tiptap`, TipTap 3's fork of it, which keeps the check)
 * accepts `#rrggbb` only (`rxValidColor` in its cursor plugin), and it builds
 * a peer's *selection* highlight by appending an alpha byte to whatever string
 * it was given: `hsl(210 70% 45%)70` is not a colour, so the highlight
 * rendered as nothing while the caret border — plain CSS, no concatenation —
 * looked right. The library warned on the console once per peer for as long as
 * this existed, and nothing was reading the console until `fixtures.ts`.
 *
 * Seeded on the user id, where the avatar's `hueOf` is seeded on the address.
 * They are deliberately left apart: unifying them would reshuffle the colour
 * of every avatar in every existing workspace to make two decorations agree.
 */
export function colorForUser(userId: string): string {
  let hash = 0;
  for (let index = 0; index < userId.length; index++) {
    hash = (hash * 31 + userId.charCodeAt(index)) | 0;
  }
  return hslHex(Math.abs(hash) % 360, 0.7, 0.45);
}

/** HSL to `#rrggbb`, the standard conversion. */
export function hslHex(hue: number, saturation: number, lightness: number): string {
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const secondary = chroma * (1 - Math.abs(((hue / 60) % 2) - 1));
  const base = lightness - chroma / 2;
  const sector = Math.floor(hue / 60) % 6;
  const [red, green, blue] = (
    [
      [chroma, secondary, 0],
      [secondary, chroma, 0],
      [0, chroma, secondary],
      [0, secondary, chroma],
      [secondary, 0, chroma],
      [chroma, 0, secondary],
    ] as const
  )[sector]!;
  const byte = (value: number) =>
    Math.round((value + base) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${byte(red)}${byte(green)}${byte(blue)}`;
}
