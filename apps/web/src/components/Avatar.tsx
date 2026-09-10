import { useEffect, useState } from "react";
import { remSize } from "../units";

/**
 * User avatar (B22), the legacy `{{> avatar}}` chain: uploaded image →
 * Gravatar (`d=404`, so a missing Gravatar 404s and the img hides itself) →
 * initials on a deterministic colour. Gravatar hashes are SHA-256 of the
 * lowercased trimmed email (supported alongside md5 since 2023), which Web
 * Crypto can compute — no md5 vendoring.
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

export async function gravatarUrl(email: string, size: number): Promise<string> {
  const bytes = new TextEncoder().encode(email.trim().toLowerCase());
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `https://www.gravatar.com/avatar/${hex}?d=404&s=${size}`;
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
  const [gravatar, setGravatar] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const source = image || gravatar;

  useEffect(() => {
    setFailed(false);
    if (image || !email) {
      setGravatar(null);
      return;
    }
    let cancelled = false;
    void gravatarUrl(email, Math.max(64, size * 2)).then((url) => {
      if (!cancelled) setGravatar(url);
    });
    return () => {
      cancelled = true;
    };
  }, [image, email, size]);

  if (source && !failed)
    return (
      <img
        className={`shrink-0 rounded-full object-cover ${className}`}
        style={{ width: remSize(size), height: remSize(size) }}
        src={source}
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
