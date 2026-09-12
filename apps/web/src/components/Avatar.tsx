import { useEffect, useState } from "react";
import { remSize } from "../units";

/**
 * User avatar (B22): an uploaded image, or initials on a deterministic colour.
 *
 * The legacy `{{> avatar}}` chain had a third link between those two —
 * Gravatar, keyed by a hash of the address — and B72 removed it. Not because
 * it did not work, but because of *whose* address it sent. A member opening a
 * table renders an avatar for every colleague on it, so their browser handed
 * gravatar.com the SHA-256 of a dozen addresses that were not theirs to give,
 * along with their own IP and referrer. Nobody in that exchange had been
 * asked, and the one person who could have consented was not the one making
 * the request. A hash is not anonymity either: addresses are enumerable, and
 * these hashes get reversed against breach lists as a matter of routine.
 *
 * That it also fired on a self-hosted deployment — an operator who chose to
 * hold their own data, still phoning a third party once per colleague per
 * screen — is what settled it against the argument /your-data makes.
 *
 * What was lost is small and was measured before it was dropped: Gravatar
 * coverage is thin enough that the overwhelmingly common outcome was a 404
 * round-trip followed by the initials this draws anyway. If it ever comes
 * back it comes back as something a deployment turns on, with the trade
 * written down.
 */

export function initialsOf(name?: string | null, email?: string | null): string {
  const source = name?.trim() || email?.split("@")[0]?.trim() || "";
  if (!source) return "-_-";
  const words = source.split(/[\s._-]+/).filter(Boolean);
  const first = words[0]?.[0] ?? "";
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase() || "-_-";
}

/** Deterministic hue so a user keeps their colour everywhere. */
export function hueOf(seed: string): number {
  let hash = 0;
  for (let index = 0; index < seed.length; index++) hash = (hash * 31 + seed.charCodeAt(index)) | 0;
  return ((hash % 360) + 360) % 360;
}

export function Avatar({
  name,
  email,
  image,
  size = 24,
  className = "",
}: {
  name?: string | null;
  email?: string | null;
  image?: string | null;
  size?: number;
  className?: string;
}) {
  // An uploaded image can still 404 — the file was deleted, the URL expired —
  // and the initials are the fallback for that as well as for having none.
  const [failed, setFailed] = useState(false);
  // A new URL deserves a fresh attempt: the same component instance is reused
  // for whoever the row now holds, and without this one broken image would
  // keep the next person's from ever being tried.
  // biome-ignore lint/correctness/useExhaustiveDependencies: resetting *on* the image changing is the point
  useEffect(() => setFailed(false), [image]);

  if (image && !failed)
    return (
      <img
        className={`shrink-0 rounded-full object-cover ${className}`}
        style={{ width: remSize(size), height: remSize(size) }}
        src={image}
        alt={name || email || "avatar"}
        onError={() => setFailed(true)}
      />
    );
  return (
    <span
      className={`flex shrink-0 select-none items-center justify-center rounded-full font-medium text-gray-800 ${className}`}
      style={{
        width: remSize(size),
        height: remSize(size),
        fontSize: remSize(Math.max(9, Math.round(size * 0.4))),
        // B75 — a pale tint with dark initials, where this was a mid-tone with
        // white ones. White on `hsl(h 55% 45%)` measures 2.26:1 at its worst
        // hue (yellow) against AA's 4.5, and no single lightness fixes it:
        // choosing the text colour per hue still bottoms out at 3.84 around
        // orange, because the crossover sits below the threshold either way.
        // The other direction does fix it — dark text on `l=88%` is 9.77:1 at
        // ITS worst hue. The hue is untouched, so a person keeps the colour
        // they are recognised by; only the tint and the text change.
        backgroundColor: `hsl(${hueOf(email || name || "?")} 55% 88%)`,
      }}
      title={name || email || undefined}
    >
      {initialsOf(name, email)}
    </span>
  );
}
